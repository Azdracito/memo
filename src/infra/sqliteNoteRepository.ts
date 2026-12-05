import type { Database } from "bun:sqlite";
import type { Note } from "../domain/note";
import type { NoteRepository } from "../ports";

interface Row {
  id: string;
  data: string;
  updated: number;
}

export class SqliteNoteRepository implements NoteRepository {
  constructor(private readonly db: Database) {}

  list(): Note[] {
    return this.db
      .query<Row, []>("SELECT id, data, updated FROM notes ORDER BY updated DESC")
      .all()
      .map((r) => ({ id: r.id, data: JSON.parse(r.data), updated: r.updated }));
  }

  save(note: Note): void {
    // Un onglet resté ouvert avec une vieille version n'écrase pas une version plus récente.
    this.db
      .query(
        `INSERT INTO notes (id, data, updated) VALUES (?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated = excluded.updated
         WHERE excluded.updated >= notes.updated`,
      )
      .run(note.id, JSON.stringify(note.data), note.updated);
  }

  delete(id: string): void {
    this.db.query("DELETE FROM notes WHERE id = ?").run(id);
  }
}
