const SYNTHETIC_EMAIL_DOMAINS = ['@phone.buymore.ml', '@buymore-user.local'] as const

/**
 * Détecte les adresses email synthétiques générées pour les comptes créés par téléphone.
 */
export function isSyntheticPhoneEmail(email?: string | null): boolean {
  if (!email) return false
  const normalized = email.trim().toLowerCase()
  return SYNTHETIC_EMAIL_DOMAINS.some((domain) => normalized.endsWith(domain))
}

/**
 * Extrait un numéro de téléphone lisible depuis un email synthétique
 * (ex: "92590362@phone.buymore.ml" ou "22392590362@phone.buymore.ml" -> "+223 92 59 03 62").
 */
export function extractPhoneFromSyntheticEmail(email?: string | null): string | null {
  if (!email || !isSyntheticPhoneEmail(email)) return null

  const localPart = email.trim().split('@')[0] || ''
  const digits = localPart.replace(/\D/g, '')
  if (!digits) return null

  // Numéro malien 8 chiffres (ex: 92590362)
  if (digits.length === 8) {
    const formatted = digits.replace(/(\d{2})(?=\d)/g, '$1 ').trim()
    return `+223 ${formatted}`
  }

  // Numéro malien avec indicatif 223 (ex: 22392590362)
  if (digits.length === 11 && digits.startsWith('223')) {
    const local8 = digits.slice(3)
    const formatted = local8.replace(/(\d{2})(?=\d)/g, '$1 ').trim()
    return `+223 ${formatted}`
  }

  // Autre format international plausible
  if (digits.length >= 8) {
    return `+${digits}`
  }

  return null
}

/**
 * Retourne l'email réel à afficher, ou null s'il est absent ou synthétique.
 */
export function getDisplayEmail(email?: string | null): string | null {
  if (!email) return null
  const trimmed = email.trim()
  if (!trimmed || isSyntheticPhoneEmail(trimmed)) return null
  return trimmed
}

/**
 * Retourne le numéro de téléphone réel, ou celui extrait d'un email synthétique si absent.
 */
export function getDisplayPhone(phone?: string | null, email?: string | null): string | null {
  if (phone && phone.trim()) {
    return phone.trim()
  }
  return extractPhoneFromSyntheticEmail(email)
}
