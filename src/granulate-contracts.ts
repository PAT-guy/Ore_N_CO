export const GRANULATE_CONTRACTS = {
  sand: { client: 'Centrale à béton', min: 0, max: 4, tonnes: 300, price: 18 },
  gravel: { client: 'Usine de préfabrication', min: 4, max: 8, tonnes: 450, price: 24 },
  concrete: { client: 'Négoce béton', min: 8, max: 16, tonnes: 600, price: 21 },
  road: { client: 'Chantier routier', min: 16, max: 32, tonnes: 900, price: 16 },
} as const;

export type GranulateContractId = keyof typeof GRANULATE_CONTRACTS;
export type ContractProgress = Partial<Record<GranulateContractId, number>>;
export const isContractId = (id: unknown): id is GranulateContractId =>
  typeof id === 'string' && Object.hasOwn(GRANULATE_CONTRACTS, id);

export function contractComplete(id: GranulateContractId, progress?: ContractProgress) {
  return (progress?.[id] ?? 0) >= GRANULATE_CONTRACTS[id].tonnes - 1e-6;
}

export function contractAccepts(id: GranulateContractId, total: number, fractions: Record<string, number>) {
  const { min, max } = GRANULATE_CONTRACTS[id];
  let accepted = 0;
  for (const [diameter, tonnes] of Object.entries(fractions)) {
    const mm = Number(diameter);
    if (mm > min && mm <= max) accepted += tonnes;
  }
  return total > 0 && Math.abs(accepted - total) <= 1e-6;
}
