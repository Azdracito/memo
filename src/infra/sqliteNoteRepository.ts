import type { Database } from "bun:sqlite";
import type { Note, NoteWrite } from "../domain/note";
import type { NoteRepository } from "../ports";

interface Row {
  id: string;
  data: string;
  updated: number;
}

const toNote = (r: Row): Note => ({ id: r.id, data: JSON.parse(r.data), updated: r.updated });

export class SqliteNoteRepository implements NoteRepository {
  constructor(private readonly db: Database) {}

  list(): Note[] {
    return this.db.query<Row, []>("SELECT id, data, updated FROM notes ORDER BY updated DESC").all().map(toNote);
  }

  save(note: NoteWrite): Note | null {
    return this.db.transaction((): Note | null => {
      const row = this.db.query<Row, [string]>("SELECT id, data, updated FROM notes WHERE id = ?").get(note.id);
      if (row) {
        // L'appareil a travaillé sur une version dépassée (modifiée ailleurs depuis) : conflit, rien n'est écrasé.
        if (note.base !== undefined && row.updated > note.base) return toNote(row);
        // Ancienne interface : une version plus ancienne est ignorée.
        if (note.base === undefined && note.updated < row.updated) return null;
      }
      this.db
        .query(
          `INSERT INTO notes (id, data, updated) VALUES (?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated = excluded.updated`,
        )
        .run(note.id, JSON.stringify(note.data), note.updated);
      return null;
    })();
  }

  delete(id: string): void {
    this.db.query("DELETE FROM notes WHERE id = ?").run(id);
  }
}
