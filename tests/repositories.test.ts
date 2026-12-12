import { describe, expect, test } from "bun:test";
import { parseNote, ValidationError } from "../src/domain/note";
import { openDatabase } from "../src/infra/sqlite";
import { SqliteNoteRepository } from "../src/infra/sqliteNoteRepository";
import { SqliteSessionStore } from "../src/infra/sqliteSessionStore";

describe("SqliteNoteRepository", () => {
  test("enregistre, liste du plus récent au plus ancien, supprime", () => {
    const repo = new SqliteNoteRepository(openDatabase(":memory:"));
    repo.save({ id: "a", data: { title: "A" }, updated: 1 });
    repo.save({ id: "b", data: { title: "B" }, updated: 2 });
    expect(repo.list().map((n) => n.id)).toEqual(["b", "a"]);
    repo.delete("a");
    expect(repo.list().map((n) => n.id)).toEqual(["b"]);
  });

  test("une version plus ancienne n'écrase pas la plus récente", () => {
    const repo = new SqliteNoteRepository(openDatabase(":memory:"));
    repo.save({ id: "a", data: { title: "récent" }, updated: 20 });
    repo.save({ id: "a", data: { title: "ancien" }, updated: 10 });
    expect(repo.list()[0]?.data).toEqual({ title: "récent" });
  });

  test("une modification faite sur une version dépassée est refusée (conflit), même plus récente", () => {
    const repo = new SqliteNoteRepository(openDatabase(":memory:"));
    expect(repo.save({ id: "a", data: { title: "10h30" }, updated: 1030, base: 0 })).toBeNull();
    expect(repo.save({ id: "a", data: { title: "10h35 (PC)" }, updated: 1035, base: 1030 })).toBeNull();
    // Le téléphone avait gardé la version de 10h30 : sa modification de 11h ne passe pas.
    const conflict = repo.save({ id: "a", data: { title: "11h (téléphone)" }, updated: 1100, base: 1030 });
    expect(conflict).toEqual({ id: "a", data: { title: "10h35 (PC)" }, updated: 1035 });
    expect(repo.list()[0]?.data).toEqual({ title: "10h35 (PC)" });
    // À jour, elle passe.
    expect(repo.save({ id: "a", data: { title: "11h" }, updated: 1100, base: 1035 })).toBeNull();
    expect(repo.list()[0]?.data).toEqual({ title: "11h" });
  });
});

describe("parseNote", () => {
  test("refuse un identifiant dangereux", () => {
    expect(() => parseNote("../x", { data: {}, updated: 1 })).toThrow(ValidationError);
  });
  test("refuse une note sans date", () => {
    expect(() => parseNote("a", { data: {} })).toThrow(ValidationError);
  });
});

describe("SqliteSessionStore", () => {
  test("crée, retrouve, expire et supprime une session", () => {
    let now = 1000;
    const store = new SqliteSessionStore(openDatabase(":memory:"), () => now);
    const token = store.create({ name: "U", email: "u@x", expiresAt: 2000 });
    expect(store.find(token)?.email).toBe("u@x");
    expect(store.find("faux")).toBeNull();
    now = 3000;
    expect(store.find(token)).toBeNull();
    now = 1000;
    store.delete(token);
    expect(store.find(token)).toBeNull();
  });
});
