import type { CreateFuel, FuelDraft } from "../../core/models/fuel";

export async function replayFuelDraft(
  draft: FuelDraft,
  operations: {
    create(input: CreateFuel): Promise<string>;
    upload(id: string, path: string): Promise<void>;
    save(draft: FuelDraft): Promise<void>;
    removePhoto(path: string): Promise<void>;
    finish(id: string): Promise<void>;
  },
) {
  if (!draft.serverId && draft.create) {
    draft.serverId = await operations.create(draft.create);
    await operations.save(draft);
  }
  if (!draft.serverId)
    throw new Error("Fuel draft is missing its server reference.");
  if (draft.receiptPath) {
    const path = draft.receiptPath;
    await operations.upload(draft.serverId, path);
    delete draft.receiptPath;
    try {
      await operations.save(draft);
    } catch (error) {
      draft.receiptPath = path;
      throw error;
    }
    await operations.removePhoto(path);
  }
  await operations.finish(draft.id);
}
