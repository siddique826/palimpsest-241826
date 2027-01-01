import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import {
  IsString,
  Length,
  Matches,
  Min,
  IsOptional,
  IsInt,
  IsIn,
} from "class-validator";
import { Position, Source, source, engine } from "./evidence";
export class Login {
  @IsIn(["curator", "examiner", "historian"]) name!: string;
  @IsString() @Length(8, 120) password!: string;
}
export class Command {
  @Matches(/^[A-Za-z0-9_-]{1,80}$/) key!: string;
  @IsInt() @Min(0) version!: number;
  @IsIn(["open", "authorise", "record", "revise", "submit", "publish"])
  action!: string;
  @IsOptional() @IsString() test?: string;
  @IsOptional() @IsIn(["yes", "no", "blank"]) answer?: string;
  @IsOptional() @IsString() reason?: string;
}
export type State = Position & {
  source: Source;
  phase: string;
  version: number;
  pending: string;
};
export function opening(src = source): State {
  return {
    phase: "Sealed",
    version: 0,
    pending: "",
    source: src,
    budget: src.collection.budget,
    readings: [],
  };
}
export function validateCommand(c: Command) {
  const keys =
    c.action === "authorise"
      ? ["test"]
      : c.action === "record"
        ? ["test", "answer"]
        : c.action === "revise"
          ? ["test", "answer", "reason"]
          : [];
  for (const k of ["test", "answer", "reason"] as const) {
    if (
      keys.includes(k)
        ? typeof c[k] !== "string" || !c[k]?.trim() || c[k]!.length > 400
        : c[k] !== undefined
    )
      throw new BadRequestException("Unexpected or missing " + k);
  }
  if (c.action === "revise" && c.answer === "blank")
    throw new BadRequestException("Cannot revise to blank");
}
export function decide(before: State, c: Command, actor: string) {
  validateCommand(c);
  const archive = engine(before.source);
  const role =
    c.action === "record" || c.action === "revise"
      ? "examiner"
      : c.action === "publish"
        ? "historian"
        : "curator";
  if (actor !== role) throw new ForbiddenException();
  if (c.version !== before.version)
    throw new ConflictException("Version conflict");
  const s = structuredClone(before);
  if (s.phase === "Sealed" && c.action === "open") s.phase = "Study";
  else if (s.phase === "Study" && c.action === "authorise") {
    if (!archive.analyse(s.readings).total)
      throw new ConflictException("Resolve the conflict first");
    const t = archive.remaining(s).find((t) => t.id === c.test);
    if (!t) throw new ConflictException("Inspection unavailable");
    s.pending = t.id;
    s.budget -= t.cost;
    s.phase = "Pending";
  } else if (s.phase === "Pending" && c.action === "record") {
    if (c.answer === "blank" && s.readings.some((r) => r.answer === "blank"))
      throw new ConflictException("Blank already used");
    if (!c.answer || c.test !== s.pending)
      throw new ConflictException("Check pending inspection");
    s.readings.push({ test: s.pending, answer: c.answer, revision: 1 });
    s.pending = "";
    s.phase = "Study";
  } else if (s.phase === "Study" && c.action === "revise") {
    const r = s.readings.find((x) => x.test === c.test);
    if (!r || !c.answer || !c.reason?.trim())
      throw new BadRequestException("Reading and reason required");
    if (r.answer === "blank" || r.answer === c.answer)
      throw new ConflictException(
        "Only opposite nonblank transcripts can replace a reading",
      );
    r.answer = c.answer;
    r.revision++;
  } else if (c.action === "submit" && s.phase === "Study") s.phase = "Review";
  else if (c.action === "publish" && s.phase === "Review")
    s.phase = "Published";
  else throw new ConflictException("Action unavailable");
  s.version++;
  return s;
}
export function view(s: State, id = "") {
  const a = engine(s.source),
    finding = a.analyse(s.readings),
    consumed = a.consumed(s);
  const patches = [...new Set(a.collection.tests.flatMap((t) => t.patches))];
  return {
    ...s,
    id,
    collectionRevision: a.revision,
    modelRevision: a.modelRevision,
    modelVersion: a.model.version,
    consumed,
    unused: patches.filter((p) => !consumed.includes(p)),
    available:
      finding.total && !s.pending ? a.remaining(s).map((t) => t.id) : [],
    finding,
  };
}
