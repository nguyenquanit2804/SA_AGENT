// Read-only lookup over a structurally valid model, shared by views and documents.
// Relationships are matched by type plus endpoint types, which is unambiguous
// against relationships.yaml (e.g. "contains" System→Application vs Flow→FlowStep).
import {
  COLLECTION_KEYS,
  COLLECTIONS,
  type AnyEntity,
  type ArchitectureModel,
  type EntityType,
  type Relationship,
  type RelationshipType,
} from "../schema.js";

export type Indexed = { type: EntityType; entity: AnyEntity };

export class ModelIndex {
  private readonly byId = new Map<string, Indexed>();
  private readonly outRels = new Map<string, Relationship[]>();
  private readonly inRels = new Map<string, Relationship[]>();

  constructor(readonly model: ArchitectureModel) {
    for (const key of COLLECTION_KEYS) {
      for (const entity of model.entities[key] as AnyEntity[]) {
        if (!this.byId.has(entity.id)) this.byId.set(entity.id, { type: COLLECTIONS[key].type, entity });
      }
    }
    for (const rel of model.relationships) {
      push(this.outRels, rel.source.id, rel);
      push(this.inRels, rel.target.id, rel);
    }
  }

  get(id: string): Indexed | undefined {
    return this.byId.get(id);
  }

  name(id: string): string {
    return this.byId.get(id)?.entity.name ?? id;
  }

  /** Entities of one type, in canonical (ID) order. */
  all<T extends AnyEntity = AnyEntity>(type: EntityType): T[] {
    for (const key of COLLECTION_KEYS) {
      if (COLLECTIONS[key].type === type) return [...(this.model.entities[key] as T[])].sort(byId);
    }
    return [];
  }

  /** Outgoing relationships of `type`, optionally restricted to a target entity type, sorted by target ID. */
  out(id: string, type: RelationshipType, targetType?: EntityType): Relationship[] {
    return (this.outRels.get(id) ?? [])
      .filter((r) => r.type === type && (!targetType || r.target.type === targetType))
      .sort((a, b) => cmp(a.target.id, b.target.id) || cmp(a.id, b.id));
  }

  /** Incoming relationships of `type`, optionally restricted to a source entity type, sorted by source ID. */
  in(id: string, type: RelationshipType, sourceType?: EntityType): Relationship[] {
    return (this.inRels.get(id) ?? [])
      .filter((r) => r.type === type && (!sourceType || r.source.type === sourceType))
      .sort((a, b) => cmp(a.source.id, b.source.id) || cmp(a.id, b.id));
  }

  /** All relationships of `type`, in ID order. */
  rels(type: RelationshipType): Relationship[] {
    return this.model.relationships.filter((r) => r.type === type).sort(byId);
  }
}

export const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export const byId = (a: { id: string }, b: { id: string }) => cmp(a.id, b.id);

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
