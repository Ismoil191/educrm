import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/common";
import { ConfirmButton } from "@/components/confirm-button";
import { Field } from "@/components/action-form";
import { FormDialog } from "@/components/form-dialog";
import { deleteRoom, saveRoom } from "../actions";

function RoomDialog({ room }: { room?: { id: string; name: string; capacity: number | null } }) {
  return (
    <FormDialog
      title={room ? "Изменить аудиторию" : "Новая аудитория"}
      triggerLabel={room ? "Изменить" : "Новая аудитория"}
      triggerVariant={room ? "outline" : "default"}
      triggerSize={room ? "sm" : "default"}
      action={saveRoom}
    >
      {room && <input type="hidden" name="id" value={room.id} />}
      <Field label="Название" htmlFor="room-name">
        <Input id="room-name" name="name" defaultValue={room?.name} required />
      </Field>
      <Field label="Вместимость, человек" htmlFor="room-cap">
        <Input id="room-cap" name="capacity" type="number" min={1} defaultValue={room?.capacity ?? ""} />
      </Field>
    </FormDialog>
  );
}

export default async function RoomsPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data: rooms } = await supabase.from("rooms").select("*").order("name");

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Аудитории</h2>
          <RoomDialog />
        </div>
        {!rooms?.length ? (
          <EmptyState action={<RoomDialog />} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Название</TableHead>
                <TableHead className="text-right">Вместимость</TableHead>
                <TableHead className="w-40" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rooms.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-right">{r.capacity ?? "—"}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <RoomDialog room={r} />
                      <ConfirmButton action={deleteRoom.bind(null, r.id)} title={`Удалить аудиторию «${r.name}»?`} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
