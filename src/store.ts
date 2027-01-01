import { source, digest } from "./evidence";
import { isDeepStrictEqual } from "node:util";
import {
  DataSource,
  Entity,
  Column,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Index,
} from "typeorm";
import {
  Injectable,
  ConflictException,
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createClient } from "redis";
import {
  Command,
  State,
  decide,
  opening,
  view,
  validateCommand,
} from "./folio";
import { Counter } from "prom-client";
@Entity()
export class Folio {
  @PrimaryColumn() id!: string;
  @Column("simple-json") state!: State;
}
@Entity()
@Index(["folio", "version"], { unique: true })
@Index(["folio", "key"], { unique: true })
export class Decision {
  @PrimaryGeneratedColumn() seq!: number;
  @Column() folio!: string;
  @Column() version!: number;
  @Column() actor!: string;
  @Column() key!: string;
  @Column("simple-json") command!: Command;
  @Column("simple-json") snapshot!: State;
  @Column({ nullable: true, type: "text" }) requestId?: string;
  @Column({ nullable: true, type: "text" }) release?: string;
  @Column({ type: "simple-json", nullable: true }) response?: ReturnType<
    typeof view
  >;
  @Column() at!: string;
}
const url = process.env.DATABASE_URL;
const common = { entities: [Folio, Decision], synchronize: !url };
export const db = new DataSource(
  url
    ? {
        type: "postgres",
        url,
        extra: { connectionTimeoutMillis: 3500 },
        ...common,
      }
    : {
        type: "sqljs",
        location: process.env.DB_FILE || "palimpsest.sqlite",
        autoSave: true,
        ...common,
      },
);
const hits = new Counter({
  name: "palimpsest_cache_reads_total",
  help: "Read paths",
  labelNames: ["result"],
});
const commits = new Counter({
  name: "palimpsest_decisions_total",
  help: "Decisions",
  labelNames: ["action"],
});
const cache = process.env.REDIS_URL
  ? createClient({ url: process.env.REDIS_URL, disableOfflineQueue: true })
  : null;
cache?.on("error", () => console.warn("Cache offline"));
export async function init() {
  await db.initialize();
  if (cache)
    void cache.connect().catch(() => console.warn("Cache unavailable"));
}
@Injectable()
export class Ledger {
  private tail = Promise.resolve();
  async events(id: string) {
    return db
      .getRepository(Decision)
      .find({ where: { folio: id }, order: { version: "ASC" } });
  }
  async read(id: string, cut?: number, res?: any) {
    const latest =
      (await db.getRepository(Folio).findOneBy({ id }))?.state ?? opening();
    const v = cut ?? latest.version;
    if (!Number.isInteger(v) || v < 0 || v > latest.version)
      throw new BadRequestException("Unknown version");
    const frozen = latest.source || source;
    const k = ["pal:v2", digest(frozen), id, v].join(":");
    const hit = cache?.isReady ? await cache.get(k).catch(() => null) : null;
    if (hit) {
      try {
        const data = JSON.parse(hit);
        if (data.id === id && data.version === v) {
          hits.inc({ result: "hit" });
          res?.setHeader("X-Cache", "hit");
          return data as ReturnType<typeof view>;
        }
      } catch {}
    }
    const result = cache?.isReady ? "miss" : "bypass";
    hits.inc({ result });
    res?.setHeader("X-Cache", result);
    const entry =
      v && v !== latest.version
        ? await db.getRepository(Decision).findOneBy({ folio: id, version: v })
        : null;
    if (v && v !== latest.version && !entry)
      throw new ServiceUnavailableException("Missing history");
    const data =
      entry?.response ??
      view(
        v
          ? { ...(entry?.snapshot || latest), source: frozen }
          : opening(frozen),
        id,
      );
    if (cache?.isReady)
      await cache.set(k, JSON.stringify(data), { EX: 20 }).catch(() => null);
    return data;
  }
  async apply(
    id: string,
    c: Command,
    actor: string,
    requestId = "local",
    res?: any,
  ) {
    validateCommand(c);
    const run = () =>
      db.transaction(async (manager) => {
        const repo = manager.getRepository(Folio);
        if (url) {
          await manager.query("SET LOCAL lock_timeout='3s'");
          await manager.query(
            "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
            [id],
          );
        }
        const folio =
          (await repo.findOne({
            where: { id },
            ...(url ? { lock: { mode: "pessimistic_write" as const } } : {}),
          })) ?? repo.create({ id, state: opening() });
        const journal = manager.getRepository(Decision);
        const prev = await journal.findOneBy({ folio: id, key: c.key });
        if (prev) {
          if (
            prev.actor !== actor ||
            !isDeepStrictEqual(prev.command, JSON.parse(JSON.stringify(c)))
          )
            throw new ConflictException("Command key has different meaning");
          return {
            accepted: false,
            data:
              prev.response ??
              view(
                { ...prev.snapshot, source: prev.snapshot.source || source },
                id,
              ),
          };
        }
        folio.state.source ??= source;
        folio.state = decide(folio.state, c, actor);
        const data = view(folio.state, id);
        await repo.save(folio);
        await journal.insert({
          folio: id,
          version: folio.state.version,
          key: c.key,
          actor,
          command: c,
          snapshot: folio.state,
          requestId,
          release: process.env.RELEASE_ID || "palimpsest-2",
          response: data,
          at: new Date().toISOString(),
        } as any);
        return { accepted: true, data };
      });
    const op = url ? run() : this.tail.then(run);
    if (!url)
      this.tail = op.then(
        () => {},
        () => {},
      );
    const { accepted, data } = await op;
    if (accepted) commits.inc({ action: c.action });
    res?.setHeader("X-Decision", accepted ? "accepted" : "replayed");
    res?.setHeader("X-Version", String(data.version));
    return data;
  }
}
