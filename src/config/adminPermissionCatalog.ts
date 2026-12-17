import { ALL_PERMISSIONS } from '../hooks/usePermissions'

export const ADMIN_PERMISSION_GROUPS = {
  'Utilisateurs': [
    { id: ALL_PERMISSIONS.USERS_VIEW, label: 'Voir les utilisateurs' },
    { id: ALL_PERMISSIONS.USERS_CREATE, label: 'Créer des utilisateurs' },
    { id: ALL_PERMISSIONS.USERS_EDIT, label: 'Modifier les utilisateurs' },
    { id: ALL_PERMISSIONS.USERS_DELETE, label: 'Supprimer les utilisateurs' },
    { id: ALL_PERMISSIONS.USERS_RESET_PASSWORD, label: 'Réinitialiser les mots de passe' },
    { id: ALL_PERMISSIONS.USERS_CHANGE_STATUS, label: 'Changer le statut des utilisateurs' },
  ],
  'Boutiques': [
    { id: ALL_PERMISSIONS.SHOPS_VIEW, label: 'Voir les boutiques' },
    { id: ALL_PERMISSIONS.SHOPS_CREATE, label: 'Créer des boutiques' },
    { id: ALL_PERMISSIONS.SHOPS_VALIDATE, label: 'Valider les boutiques' },
    { id: ALL_PERMISSIONS.SHOPS_EDIT, label: 'Modifier les boutiques' },
    { id: ALL_PERMISSIONS.SHOPS_DELETE, label: 'Supprimer les boutiques' },
  ],
  'Produits': [
    { id: ALL_PERMISSIONS.PRODUCTS_VIEW, label: 'Voir les produits' },
    { id: ALL_PERMISSIONS.PRODUCTS_CREATE, label: 'Créer des produits' },
    { id: ALL_PERMISSIONS.PRODUCTS_EDIT, label: 'Modifier les produits' },
    { id: ALL_PERMISSIONS.PRODUCTS_DELETE, label: 'Supprimer les produits' },
    { id: ALL_PERMISSIONS.PRODUCTS_MODERATE, label: 'Modérer les produits' },
  ],
  'Commandes': [
    { id: ALL_PERMISSIONS.ORDERS_VIEW, label: 'Voir les commandes' },
    { id: ALL_PERMISSIONS.ORDERS_CREATE, label: 'Créer des commandes' },
    { id: ALL_PERMISSIONS.ORDERS_MANAGE, label: 'Gérer les commandes' },
    { id: ALL_PERMISSIONS.ORDERS_CANCEL, label: 'Annuler les commandes' },
  ],
  'Catégories': [
    { id: ALL_PERMISSIONS.CATEGORIES_VIEW, label: 'Voir les catégories' },
    { id: ALL_PERMISSIONS.CATEGORIES_CREATE, label: 'Créer des catégories' },
    { id: ALL_PERMISSIONS.CATEGORIES_EDIT, label: 'Modifier les catégories' },
    { id: ALL_PERMISSIONS.CATEGORIES_DELETE, label: 'Supprimer les catégories' },
  ],
  'Avis': [
    { id: ALL_PERMISSIONS.REVIEWS_VIEW, label: 'Voir les avis' },
    { id: ALL_PERMISSIONS.REVIEWS_MODERATE, label: 'Modérer les avis' },
    { id: ALL_PERMISSIONS.REVIEWS_DELETE, label: 'Supprimer les avis' },
  ],
  'Messages': [
    { id: ALL_PERMISSIONS.MESSAGES_VIEW, label: 'Voir les messages client-vendeur' },
    { id: ALL_PERMISSIONS.MESSAGES_MANAGE, label: 'Gérer les messages' },
    { id: ALL_PERMISSIONS.MESSAGES_DELETE, label: 'Supprimer les messages' },
  ],
  'Notifications': [
    { id: ALL_PERMISSIONS.NOTIFICATIONS_VIEW, label: 'Voir les notifications' },
    { id: ALL_PERMISSIONS.NOTIFICATIONS_SEND, label: 'Envoyer des notifications' },
    { id: ALL_PERMISSIONS.NOTIFICATIONS_MANAGE, label: 'Gérer les notifications' },
  ],
  'Rapports & Statistiques': [
    { id: ALL_PERMISSIONS.REPORTS_VIEW, label: 'Voir les rapports' },
    { id: ALL_PERMISSIONS.REPORTS_EXPORT, label: 'Exporter les rapports' },
    { id: ALL_PERMISSIONS.STATISTICS_VIEW, label: 'Voir les statistiques' },
    { id: ALL_PERMISSIONS.STATISTICS_EXPORT, label: 'Exporter les statistiques' },
    { id: ALL_PERMISSIONS.ANALYTICS_VIEW, label: 'Voir les analytics' },
    { id: ALL_PERMISSIONS.ANALYTICS_POSTHOG_VIEW, label: 'Voir les rapports PostHog (trafic & comportement)' },
  ],
  'Modération': [
    { id: ALL_PERMISSIONS.MODERATION_VIEW, label: 'Voir la modération' },
    { id: ALL_PERMISSIONS.MODERATION_MANAGE, label: 'Gérer la modération' },
  ],
  'Paramètres': [
    { id: ALL_PERMISSIONS.SETTINGS_VIEW, label: 'Voir les paramètres' },
    { id: ALL_PERMISSIONS.SETTINGS_EDIT, label: 'Modifier les paramètres' },
  ],

  'SMS': [
    { id: ALL_PERMISSIONS.SMS_VIEW, label: 'Consulter l’historique des SMS' },
    { id: ALL_PERMISSIONS.SMS_SEND, label: 'Préparer et envoyer des campagnes SMS' },
    { id: ALL_PERMISSIONS.SMS_SETTINGS, label: 'Configurer les numéros d’alerte SMS' },
  ],
  'Contenu et promotions': [
    { id: ALL_PERMISSIONS.HOMEPAGE_VIEW, label: 'Voir la gestion de la page d’accueil' },
    { id: ALL_PERMISSIONS.HOMEPAGE_EDIT, label: 'Modifier la page d’accueil' },
    { id: ALL_PERMISSIONS.FLASHSALES_VIEW, label: 'Voir les ventes flash' },
    { id: ALL_PERMISSIONS.FLASHSALES_MANAGE, label: 'Gérer les ventes flash' },
    { id: ALL_PERMISSIONS.COUPONS_VIEW, label: 'Voir les coupons' },
    { id: ALL_PERMISSIONS.COUPONS_MANAGE, label: 'Gérer les coupons' },
  ],
  'Newsletter': [
    { id: ALL_PERMISSIONS.NEWSLETTER_VIEW, label: 'Voir les abonnés Newsletter' },
    { id: ALL_PERMISSIONS.NEWSLETTER_MANAGE, label: 'Retirer des abonnés Newsletter' },
    { id: ALL_PERMISSIONS.NEWSLETTER_EXPORT, label: 'Exporter les abonnés Newsletter' },
  ],
  'Revenus et retraits': [
    { id: ALL_PERMISSIONS.REVENUE_VIEW, label: 'Consulter les revenus et retraits' },
    { id: ALL_PERMISSIONS.REVENUE_MANAGE, label: 'Gérer les commissions et retraits' },
  ],
}
