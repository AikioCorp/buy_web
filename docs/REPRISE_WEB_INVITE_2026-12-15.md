# Reprise Web — parcours invité, variantes et rework qualité — 15 décembre 2026

Finalisation des corrections Web dans `C:\Dev\Projet\Projet buymore\Buy_Web` après alignement complet sur le contrat API `Buy_api` et rework suite à la revue indépendante de Buymore Qualité. Travail sauvegardé dans les fichiers, sans commit ni déploiement. Aucun appel à l'API de production, aucun paiement réel, aucun envoi WhatsApp/SMS.

## Travail réalisé

### 1. Parcours WhatsApp invité et connecté aligné sur le contrat API
- `LoginPopup` accepte `onGuestContinue` sur ses 3 modes (connexion téléphone OTP, inscription téléphone OTP, connexion/inscription email) ; les autres usages conservent `onClose`.
- `WhatsAppPhonePopup` collecte `customer_name` (nom complet obligatoire, 1..200 caractères trimmés) et `customer_phone` (numéro malien normalisé `+223...`, obligatoire) en préservant la structure et l'esthétique existantes.
- `ordersService.createGuestWhatsAppOrder` (`POST /api/orders/whatsapp-guest`) et `ordersService.createWhatsAppOrder` (`POST /api/orders/whatsapp`) envoient `order_source: 'website'` et supportent l'en-tête HTTP optionnel `Idempotency-Key` via `apiClient.post`.
- `whatsappRequest.ts` valide avant réseau : taille panier `1..100`, quantités entières `1..100`, identifiants valides, absence de doublons `(product_id, variant_id)`, `customer_name` (`1..200`) et `customer_phone` normalisé `+223...`.
- Exploitation de l'enveloppe `{ success: true, data }` et des métadonnées serveur (`checkout_kind`, `request_only`, `stock_reserved: false`, `whatsapp_sent: false`) dans `WhatsAppRequestResult`.
- Demande explicitement à confirmer, stock non réservé, lien WhatsApp manuel sans ouverture automatique (`window.open` non appelé), panier conservé après succès et bouton désactivé pour la même signature panier.
- Verrou synchrone par `ref` pendant la requête et clé `Idempotency-Key` stable conservée en `ref` lors d'un retry après erreur réseau/serveur sur la même tentative, renouvelée uniquement quand le panier ou le contact change.

### 2. Variantes de bout en bout
- `cartStore.ts` (`src/stores/cartStore.ts` et réexport `src/store/cartStore.ts`) :
  - `getEffectivePrice(product, variantId)` aligné sur le calcul serveur (`variant.price` fixe, sinon promo active ou `base_price` + `price_modifier`).
  - `getRegularPrice`, `getVariantLabel`, `getCartItemKey(productId, variantId)` et `normalizeCartItems` (compatibilité avec d'anciennes lignes `localStorage` sans `variant_id` ou avec `variant_id: null/0`, avec déduplication par couple `(product_id, variant_id || 0)` à la réhydratation et sur chaque action).
  - `addItem`, `updateQuantity`, `removeItem` et `getItem` ciblent tous le couple `(product_id, variant_id)`.
- `CartPage.tsx`, `CheckoutPage.tsx` et `ProductDetailPage.tsx` : affichage du prix et du libellé de variante, clés React uniques `(product_id, variant_id || 0)`, blocage si variante requise non sélectionnée, variantes inactives ou en rupture désactivées, quantités bornées `1..100`.
- Ajout rapide sur `ProductCard.tsx`, `HomePage.tsx`, `ProductsPage.tsx`, `ShopDetailPage.tsx` et `FavoritesPage.tsx` : redirection vers la fiche produit si `product.variants` est non vide afin d'éviter une ligne orpheline sans variante.

### 3. Rework qualité `CheckoutPage.tsx`, `ordersService.ts` et `Idempotency-Key`
- Retrait de `delivery_fee` du payload de `CheckoutPage.tsx` et du contrat `CreateOrderData` / `ordersService.createOrder` (le serveur calcule seul les frais de livraison et totaux) ; ajout explicite de `order_source: 'website'`.
- Suppression des `console.log` qui exposaient `orderData`, la réponse commande et les données personnelles client (`full_name`, `phone`, `email`, adresse) dans `CheckoutPage.tsx`.
- Priorité au `total_amount` retourné par le serveur pour `analytics.orderCreated` et affichage de la référence + total serveur sur l'écran de confirmation post-création.
- Support `Idempotency-Key` dans `apiClient.post`, `src/lib/idempotency.ts`, `ordersService` (`createOrder`, `createWhatsAppOrder`, `createGuestWhatsAppOrder`), `useWhatsAppRequest` et `CheckoutPage.tsx` (stable sur retry après erreur réseau/serveur, renouvelée si le panier/formulaire change).
- **Reprise de paiement sécurisée (`CheckoutPage.tsx`)** : conservation en `ref`/état de la commande créée (`pendingCreatedOrderRef = { signature, orderId, orderNumber, totalAmount }`) et de la clé `Idempotency-Key` tant que le paiement n'a pas abouti ; en cas d'échec d'initialisation Mobile Money (`InTouch`), la relance sur la même signature réutilise directement `orderId` sans rappeler `ordersService.createOrder` ni réserver le stock une deuxième fois, tout en affichant le `totalAmount` serveur en attente de paiement. La commande en attente et la clé sont réinitialisées dès que la signature du checkout change.

## Fichiers modifiés ou créés (chemins absolus)

- `C:\Dev\Projet\Projet buymore\Buy_Web\package.json`
- `C:\Dev\Projet\Projet buymore\Buy_Web\pnpm-lock.yaml`
- `C:\Dev\Projet\Projet buymore\Buy_Web\vitest.config.ts` (nouveau)
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\components\LoginPopup.tsx`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\components\ProductCard.tsx`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\components\WhatsAppPhonePopup.tsx`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\components\WhatsAppRequestResult.tsx` (nouveau)
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\lib\api\apiClient.ts`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\lib\api\ordersService.ts`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\lib\idempotency.ts` (nouveau)
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\lib\whatsappRequest.ts` (nouveau)
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\pages\CartPage.tsx`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\pages\CheckoutPage.tsx`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\pages\FavoritesPage.tsx`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\pages\HomePage.tsx`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\pages\ProductDetailPage.tsx`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\pages\ProductsPage.tsx`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\pages\ShopDetailPage.tsx`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\store\cartStore.ts`
- `C:\Dev\Projet\Projet buymore\Buy_Web\src\stores\cartStore.ts`
- `C:\Dev\Projet\Projet buymore\Buy_Web\tests\setup.ts` (nouveau)
- `C:\Dev\Projet\Projet buymore\Buy_Web\tests\guestCheckout.test.tsx` (nouveau)
- `C:\Dev\Projet\Projet buymore\Buy_Web\tests\whatsappRequest.test.ts` (nouveau)
- `C:\Dev\Projet\Projet buymore\Buy_Web\tests\productAndLogin.test.tsx` (nouveau)
- `C:\Dev\Projet\Projet buymore\Buy_Web\tests\checkoutOrder.test.tsx` (nouveau)
- `C:\Dev\Projet\Projet buymore\Buy_Web\docs\REPRISE_WEB_INVITE_2026-12-15.md` (ce rapport)

## Contrôles exécutés après les modifications finales

Toutes les commandes exécutées dans `C:\Dev\Projet\Projet buymore\Buy_Web` :

- `pnpm test:coverage` : **code 0** — 4 fichiers, **33/33 tests réussis** (incluant la non-recréation de commande lors d'une reprise de paiement `mobile_money` ; couverture ciblée sur `whatsappRequest.ts`, `idempotency.ts`, `WhatsAppPhonePopup.tsx`, `WhatsAppRequestResult.tsx`, `cartStore.ts` : lignes/instructions 93,72 %, branches 76,57 %, fonctions 96,55 %).
- `pnpm typecheck` (`tsc --noEmit --incremental false`) : **code 0**.
- `pnpm build` (`tsc && vite build`) : **code 0** (avertissements préexistants : Browserslist ancien, gros chunk JS > 500 kB, import mixte `reviewsService`).
- `git diff --check` : **code 0** (avertissements de fins de ligne LF/CRLF uniquement).
- Vérification navigateur intégré (sur serveur Vite local `http://127.0.0.1:5179` + mock API local `http://127.0.0.1:3999` conforme à `order-validation.ts`, serveurs arrêtés ensuite et ports vérifiés libres) :
  - Fiche produit `/products/101` : variante rupture désactivée, sélection variante `Taille: XL` met à jour le prix (`25 000` → `30 000 FCFA`), ajout au panier.
  - Panier `/cart` : libellé `Taille: XL` et prix `30 000 FCFA`, `Passer la commande` → `LoginPopup` → `Continuer sans compte via WhatsApp` → `WhatsAppPhonePopup` (`Nom complet *` + `Numéro de téléphone *`).
  - Cas erreur HTTP 409 : alerte affichée, aucun faux reçu ni lien WhatsApp, panier conservé.
  - Cas succès HTTP 201 : reçu serveur `#BM-LOCAL-9001` (`Sous-total : 30 000 FCFA · Livraison : 1 000 FCFA`, `Total serveur : 31 000 FCFA`), mention « Stock non réservé. Aucun message WhatsApp envoyé. », lien WhatsApp manuel sans nouvel onglet ouvert, panier conservé et bouton désactivé.

## Limites restantes

- Aucun test end-to-end exécuté contre une vraie instance `Buy_api` + Supabase (tests effectués avec `fetch` simulé en Vitest et mock HTTP local en navigateur).
- `pnpm lint` reste bloqué par l'absence préexistante de configuration ESLint dans `Buy_Web` (hors périmètre de cette correction).
- L'efficacité complète de `Idempotency-Key` en cas de coupure réseau après écriture dépend de son traitement côté `Buy_api` / migration DB (travail Lead).
