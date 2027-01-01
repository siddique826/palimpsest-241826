import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
  Module,
  Param,
  Query,
  Req,
  Injectable,
  ExecutionContext,
  BadRequestException,
  UnauthorizedException,
  ValidationPipe,
  Header,
  Res,
  HttpException,
} from "@nestjs/common";
import { static as files, Request, Response, NextFunction } from "express";
import { compare, hashSync } from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID, randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { collectDefaultMetrics, register, Histogram } from "prom-client";
import { init, db, Ledger } from "./store";
import { Command, Login } from "./folio";
import {
  collection,
  model,
  recommend,
  analyse,
  inspect,
  Reading,
  engine,
  probability,
} from "./evidence";
const nodeId = process.env.INSTANCE_ID || hostname();
const release = process.env.RELEASE_ID || "palimpsest-2";
const secret = process.env.JWT_SECRET || randomBytes(48).toString("hex");
if (
  process.env.DATABASE_URL &&
  (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
)
  throw new Error("Set a shared signing key");
const credentials = new Map(
  ["curator", "examiner", "historian"].map((role) => {
    const pass = process.env[role.toUpperCase() + "_PASSWORD"];
    if (!pass) throw new Error("Configure role passwords");
    return [role, hashSync(pass, 10)];
  }),
);
const auth = { issuer: "palimpsest", audience: "console" };
const latency = new Histogram({
  name: "palimpsest_http_seconds",
  help: "HTTP latency",
  labelNames: ["method", "status"],
  buckets: [0.005, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
});
collectDefaultMetrics();
@Injectable()
class Session {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    try {
      if (!req.headers.authorization?.startsWith("Bearer ")) throw Error();
      const payload = jwt.verify(
        (req.headers.authorization || "").replace(/^Bearer /, ""),
        secret,
        { ...auth, algorithms: ["HS256"] },
      );
      req.actor = payload.sub;
    } catch {
      throw new UnauthorizedException();
    }
    if (req.params.id && !/^[a-z0-9-]{1,40}$/.test(req.params.id))
      throw new BadRequestException("Invalid folio");
    return true;
  }
}
@Controller()
class Public {
  @Get("health") async health() {
    await db.query("SELECT 1");
    return { ok: true, node: nodeId, release };
  }
  @Get("metrics")
  @Header("Content-Type", "text/plain; version=0.0.4")
  metrics() {
    return register.metrics();
  }
  @Post("login") async login(@Body() input: Login) {
    if (!(await compare(input.password, credentials.get(input.name)!)))
      throw new UnauthorizedException();
    return {
      role: input.name,
      token: jwt.sign({}, secret, {
        ...auth,
        subject: input.name,
        expiresIn: "45m",
      }),
    };
  }
}
import { IsString, Length } from "class-validator";
class Proposal {
  @IsString() @Length(1, 800) key!: string;
}
function version(at?: string) {
  if (at === undefined) return;
  if (typeof at !== "string" || !/^\d+$/.test(at))
    throw new BadRequestException("Bad integer");
  return Number(at);
}
function meta(s: any) {
  return {
    id: s.id,
    version: s.version,
    modelRevision: s.modelRevision,
    collectionRevision: s.collectionRevision,
  };
}
@Controller("api")
@UseGuards(Session)
class ConsoleApi {
  constructor(private readonly ledger: Ledger) {}
  @Get("collection") collection() {
    return {
      ...collection,
      model,
      release,
      probe: probability({ ink: 45, fibres: 70, gap: 8 }),
    };
  }
  @Get("folio/:id/plan") async plan(
    @Param("id") id: string,
    @Query("at") at?: string,
  ) {
    const s = await this.ledger.read(id, version(at));
    return { ...meta(s), ...engine(s.source).recommend(s) };
  }
  @Get("folio/:id/analysis") async analysis(
    @Param("id") id: string,
    @Query("at") at?: string,
    @Query("omit") omit?: string,
    @Query("allowance") allowance?: string,
    @Query("model") rank?: string,
  ) {
    const s = await this.ledger.read(id, version(at));
    if (
      (rank && rank !== "constant") ||
      (omit && !s.readings.some((x) => x.test === omit))
    )
      throw new BadRequestException("Invalid comparison");
    const scope = engine(s.source, version(allowance));
    return {
      ...meta(s),
      temporary: !!(omit || allowance !== undefined || rank),
      ranking: rank || s.modelVersion,
      allowance: scope.collection.allowance,
      ...scope.analyse(
        s.readings.filter((r) => r.test !== omit),
        rank === "constant",
      ),
    };
  }
  @Post("folio/:id/check") async check(
    @Param("id") id: string,
    @Body() input: Proposal,
    @Query("at") at?: string,
  ) {
    const s = await this.ledger.read(id, version(at)),
      a = engine(s.source);
    const w = a.inspect(input.key, s.readings);
    if (!w) throw new BadRequestException(a.explain(input.key, s.readings));
    return { ...meta(s), ...w };
  }
  @Get("folio/:id") state(
    @Param("id") id: string,
    @Res({ passthrough: true }) res: Response,
    @Query("at") at?: string,
  ) {
    return this.ledger.read(id, version(at), res);
  }
  @Get("folio/:id/events") events(@Param("id") id: string) {
    return this.ledger.events(id);
  }
  @Post("folio/:id") command(
    @Param("id") id: string,
    @Body() c: Command,
    @Req() req: Request & { actor: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.ledger.apply(
      id,
      c,
      req.actor,
      String(res.getHeader("X-Request-Id")),
      res,
    );
  }
}
@Module({ controllers: [Public, ConsoleApi], providers: [Session, Ledger] })
class App {}
async function main() {
  await init();
  const app = await NestFactory.create(App);
  app.useGlobalFilters({
    catch(e: any, ctx: any) {
      const res = ctx.switchToHttp().getResponse();
      const status =
        e instanceof HttpException
          ? e.getStatus()
          : e.code === "55P03"
            ? 409
            : 503;
      const body: any = e instanceof HttpException ? e.getResponse() : null;
      res.status(status).json({
        statusCode: status,
        message:
          body?.message ||
          body ||
          (status === 409 ? "Lock busy" : "Archive unavailable"),
        request: res.getHeader("X-Request-Id"),
      });
    },
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    const request = randomUUID(),
      stop = latency.startTimer();
    res.setHeader("X-Request-Id", request);
    res.setHeader("X-Node", nodeId);
    res.setHeader("Cache-Control", "no-store");
    res.on("finish", () => {
      const seconds = stop({
        method: ["GET", "POST", "HEAD"].includes(req.method)
          ? req.method
          : "other",
        status: String(res.statusCode),
      });
      console.log(
        JSON.stringify({
          request,
          node: nodeId,
          release,
          method: ["GET", "POST", "HEAD"].includes(req.method)
            ? req.method
            : "other",
          path: req.path,
          timestamp: new Date().toISOString(),
          decision: res.getHeader("X-Decision"),
          version: res.getHeader("X-Version"),
          cache: res.getHeader("X-Cache"),
          status: res.statusCode,
          seconds,
        }),
      );
    });
    next();
  });
  app.use(files("public"));
  await app.listen(
    Number(process.env.PORT || 3000),
    process.env.HOST || "127.0.0.1",
  );
}
void main();
