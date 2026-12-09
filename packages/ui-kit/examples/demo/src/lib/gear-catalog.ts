export const GEAR_SLOTS = ['head', 'chest', 'weapon', 'trinket'] as const
export type GearSlot = (typeof GEAR_SLOTS)[number]

export interface GearItem {
    readonly id: string
    readonly name: string
    readonly slot: GearSlot
    readonly ilvl: number
    readonly dps: number
    readonly source: string
}

export const GEAR_SLOT_LABELS: Readonly<Record<GearSlot, string>> = {
    head: 'Head',
    chest: 'Chest',
    weapon: 'Main Hand',
    trinket: 'Trinket',
}

export const GEAR_CATALOG: readonly GearItem[] = [
    {
        id: 'helm-stormcaller',
        name: "Stormcaller's Diadem",
        slot: 'head',
        ilvl: 88,
        dps: 142,
        source: "Temple of Ahn'Qiraj",
    },
    {
        id: 'helm-earthshatter',
        name: 'Earthshatter Headpiece',
        slot: 'head',
        ilvl: 92,
        dps: 168,
        source: 'Naxxramas',
    },
    {
        id: 'chest-cyclone',
        name: 'Cyclone Hauberk',
        slot: 'chest',
        ilvl: 86,
        dps: 155,
        source: 'Blackwing Lair',
    },
    {
        id: 'chest-skyfury',
        name: 'Skyfury Vestments',
        slot: 'chest',
        ilvl: 92,
        dps: 184,
        source: 'Naxxramas',
    },
    {
        id: 'wep-claw-chromaggus',
        name: 'Claw of Chromaggus',
        slot: 'weapon',
        ilvl: 84,
        dps: 248,
        source: 'Blackwing Lair',
    },
    {
        id: 'wep-wraith-blade',
        name: 'Wraith Blade',
        slot: 'weapon',
        ilvl: 90,
        dps: 296,
        source: 'Naxxramas',
    },
    {
        id: 'trinket-neltharion',
        name: "Neltharion's Tear",
        slot: 'trinket',
        ilvl: 83,
        dps: 126,
        source: 'Blackwing Lair',
    },
    {
        id: 'trinket-restrained',
        name: 'The Restrained Essence',
        slot: 'trinket',
        ilvl: 90,
        dps: 164,
        source: 'Naxxramas',
    },
]

export const ITEM_BY_ID: Readonly<Record<string, GearItem>> =
    Object.fromEntries(GEAR_CATALOG.map((item) => [item.id, item]))

export type SlotLoadout = Readonly<Record<GearSlot, string | null>>

export const BASE_CHARACTER_DPS = 620

export function calculateLoadoutDps(slots: SlotLoadout): number {
    let total = BASE_CHARACTER_DPS
    for (const slot of GEAR_SLOTS) {
        const itemId = slots[slot]
        if (itemId && ITEM_BY_ID[itemId]) {
            total += ITEM_BY_ID[itemId].dps
        }
    }
    return total
}

export function itemsForSlot(slot: GearSlot): readonly GearItem[] {
    return GEAR_CATALOG.filter((item) => item.slot === slot)
}

export interface DpsSourceRow {
    readonly id: string
    readonly ability: string
    readonly category: 'Spells' | 'Procs' | 'Consumables'
    readonly dps: number
    readonly sharePct: number
}

export const DPS_BREAKDOWN_ROWS: readonly DpsSourceRow[] = [
    {
        id: 'lb',
        ability: 'Lightning Bolt',
        category: 'Spells',
        dps: 582,
        sharePct: 41.2,
    },
    {
        id: 'cl',
        ability: 'Chain Lightning',
        category: 'Spells',
        dps: 324,
        sharePct: 22.9,
    },
    {
        id: 'es',
        ability: 'Earth Shock',
        category: 'Spells',
        dps: 176,
        sharePct: 12.5,
    },
    {
        id: 'ec',
        ability: 'Elemental Mastery',
        category: 'Procs',
        dps: 148,
        sharePct: 10.5,
    },
    {
        id: 'tr',
        ability: 'Trinket Surge',
        category: 'Procs',
        dps: 109,
        sharePct: 7.7,
    },
    {
        id: 'fl',
        ability: 'Flask & Wizard Oil',
        category: 'Consumables',
        dps: 74,
        sharePct: 5.2,
    },
]

export interface UpgradeCandidate {
    readonly id: string
    readonly itemName: string
    readonly slot: GearSlot
    readonly boss: string
    readonly dpsGain: number
    readonly dropChancePct: number
    readonly priority: 'BiS' | 'High' | 'Situational'
}

export const UPGRADE_CANDIDATES: readonly UpgradeCandidate[] = [
    {
        id: 'upg-wraith',
        itemName: 'Wraith Blade',
        slot: 'weapon',
        boss: 'Maexxna',
        dpsGain: 48,
        dropChancePct: 14,
        priority: 'BiS',
    },
    {
        id: 'upg-essence',
        itemName: 'The Restrained Essence',
        slot: 'trinket',
        boss: 'Sapphiron',
        dpsGain: 38,
        dropChancePct: 18,
        priority: 'BiS',
    },
    {
        id: 'upg-skyfury',
        itemName: 'Skyfury Vestments',
        slot: 'chest',
        boss: 'Four Horsemen',
        dpsGain: 29,
        dropChancePct: 22,
        priority: 'High',
    },
    {
        id: 'upg-earthshatter',
        itemName: 'Earthshatter Headpiece',
        slot: 'head',
        boss: 'Thaddius',
        dpsGain: 26,
        dropChancePct: 25,
        priority: 'High',
    },
    {
        id: 'upg-brimstone',
        itemName: 'Brimstone Staff',
        slot: 'weapon',
        boss: 'Loatheb',
        dpsGain: 19,
        dropChancePct: 16,
        priority: 'Situational',
    },
]
