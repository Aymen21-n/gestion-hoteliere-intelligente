const enumLabels: Record<string, string> = {
  GDS: 'GDS',
  TA_TO: 'TA/TO',
  DIRECT: 'Direct',
  CORPORATE: 'Corporate',
  GROUP: 'Groupes',
  GROUPS: 'Groupes',
  GROUPE: 'Groupes',
  GROUPES: 'Groupes',
  OTA: 'OTA',
  BUSINESS: 'Affaires',
  LEISURE: 'Loisirs',
  INDIVIDUAL: 'Individuel',
  INDIVIDUALS: 'Individuels',
  FAMILY: 'Famille',
  ROOM_ONLY: 'Sans repas',
  BREAKFAST: 'Petit-déjeuner',
  BED_AND_BREAKFAST: 'Petit-déjeuner',
  HALF_BOARD: 'Demi-pension',
  FULL_BOARD: 'Pension complète',
  ALL_INCLUSIVE: 'Tout compris',
  ULTRA_ALL_INCLUSIVE: 'Tout compris (ultra)',
}

const uppercaseTokens = new Set(['B2B', 'B2C', 'GDS', 'OTA', 'VIP'])

export function formatDashboardCategory(value: string) {
  const normalized = value.trim().toLocaleUpperCase('fr-FR').replace(/[\s/-]+/gu, '_')
  const enumLabel = enumLabels[normalized]
  if (enumLabel) return enumLabel

  return value
    .trim()
    .replaceAll('_', ' ')
    .split(/\s+/u)
    .map((word) => {
      const upperWord = word.toLocaleUpperCase('fr-FR')
      if (uppercaseTokens.has(upperWord)) return upperWord
      return word.toLocaleLowerCase('fr-FR').replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase('fr-FR'))
    })
    .join(' ')
}
