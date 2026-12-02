import { useState } from "react";
import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import type { Client } from "../../shared/types";
import { api } from "../lib/api";
import { Button, Empty, Field, Modal, inputCls } from "./ui";

const blank = { name: "", stir: "", address: "", contact: "", notes: "" };

export function ClientsDialog({ clients, onClose, onChange }: { clients: Client[]; onClose: () => void; onChange: (c: Client[]) => void }) {
  const [edit, setEdit] = useState<(Partial<Client> & typeof blank) | null>(null);
  const [armed, setArmed] = useState<string | null>(null);

  const save = async () => {
    if (!edit?.name.trim()) return;
    await api().saveClient(edit);
    onChange(await api().listClients());
    setEdit(null);
  };

  return (
    <Modal title="Clients (importers)" onClose={onClose} width={640}>
      {edit ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Company name">
              <input autoFocus className={inputCls} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label="STIR (tax ID)" hint="9 digits, goes into Box 8 and 9">
              <input className={inputCls} value={edit.stir} onChange={(e) => setEdit({ ...edit, stir: e.target.value.replace(/\D/g, "").slice(0, 9) })} />
            </Field>
          </div>
          <Field label="Legal address">
            <input className={inputCls} value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} />
          </Field>
          <Field label="Contact person / phone">
            <input className={inputCls} value={edit.contact} onChange={(e) => setEdit({ ...edit, contact: e.target.value })} />
          </Field>
          <Field label="Notes">
            <textarea rows={2} className={inputCls} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!edit.name.trim()} onClick={save}>
              Save client
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-3 flex items-center">
            <p className="text-xs text-ink-400">Pick a client on a declaration to fill the importer's details (Box 8/9) from here.</p>
            <Button size="sm" variant="primary" className="ml-auto" onClick={() => setEdit({ ...blank })}>
              <Plus size={13} /> Add client
            </Button>
          </div>
          {clients.length === 0 ? (
            <Empty icon={<Building2 size={28} />} title="No clients yet">
              Add the companies you clear goods for.
            </Empty>
          ) : (
            <div className="space-y-1">
              {clients.map((c) => (
                <div key={c.id} className="flex items-center gap-3 rounded-lg border border-ink-800 bg-ink-850 px-3 py-2">
                  <Building2 size={15} className="text-ink-400" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] text-ink-100">{c.name}</div>
                    <div className="text-[11px] text-ink-400">STIR {c.stir || "—"} · {c.address || "no address"}</div>
                  </div>
                  <button className="rounded p-1 text-ink-400 hover:bg-ink-750 hover:text-ink-100" onClick={() => setEdit({ ...blank, ...c })}>
                    <Pencil size={13} />
                  </button>
                  <button
                    className={armed === c.id ? "rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-700" : "rounded p-1 text-ink-400 hover:bg-ink-750 hover:text-rose-700"}
                    title="Delete client"
                    onClick={async () => {
                      if (armed !== c.id) {
                        setArmed(c.id);
                        return;
                      }
                      await api().deleteClient(c.id);
                      onChange(await api().listClients());
                    }}
                  >
                    {armed === c.id ? "Confirm delete" : <Trash2 size={13} />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
