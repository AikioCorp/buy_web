/**
 * Store Zustand pour l'authentification
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { authService, apiClient, type User, type UserRole } from '../lib/api';
import { buildPostHogPersonProperties, identifyPostHogUser, resetPostHog } from '../lib/analytics/posthog';
import analytics from '../lib/analytics/tracker';
import { useDashboardStore } from './dashboardStore';
import { useAdminCacheStore } from './adminCacheStore';

const clearSessionCaches = () => {
  useDashboardStore.getState().clearCache();
  useAdminCacheStore.getState().clearCache();
};

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  role: UserRole | null;

  // Actions
  login: (identifier: string, password: string, method?: 'email' | 'phone') => Promise<boolean>;
  register: (data: any) => Promise<boolean | 'requires_otp'>;
  logout: () => Promise<void>;
  loadUser: () => Promise<void>;
  clearError: () => void;
  getRole: () => UserRole | null;
  hasRole: (role: UserRole) => boolean;
  isVendor: () => boolean;
  isAdmin: () => boolean;
  isSuperAdmin: () => boolean;
}

// Fonction pour traduire les messages d'erreur en français
const translateErrorMessage = (message: string): string => {
  const translations: Record<string, string> = {
    'Invalid credentials': 'Identifiants incorrects',
    'Invalid login credentials': 'Identifiants de connexion incorrects',
    'User not found': 'Utilisateur non trouvé',
    'Incorrect password': 'Mot de passe incorrect',
    'Email already exists': 'Cet email est déjà utilisé',
    'Phone already exists': 'Ce numéro de téléphone est déjà utilisé',
    'Invalid email': 'Email invalide',
    'Invalid phone': 'Numéro de téléphone invalide',
    'Password too short': 'Mot de passe trop court',
    'User already exists': 'Cet utilisateur existe déjà',
    'Database error': 'Erreur de base de données',
    'Failed to create user': 'Échec de la création de l\'utilisateur',
    'Failed to sign in': 'Échec de la connexion',
    'Network error': 'Erreur réseau',
    'Server error': 'Erreur serveur',
    'Unauthorized': 'Non autorisé',
    'Forbidden': 'Accès interdit',
    'Not found': 'Non trouvé',
  };

  // Chercher une correspondance exacte
  if (translations[message]) {
    return translations[message];
  }

  // Chercher une correspondance partielle
  for (const [key, value] of Object.entries(translations)) {
    if (message.toLowerCase().includes(key.toLowerCase())) {
      return value;
    }
  }

  // Retourner le message original s'il est déjà en français ou non traduit
  return message;
};

// Déterminer le rôle basé sur les données de l'utilisateur
// Hiérarchie: super_admin > admin > vendor > client
const determineRole = (user: User | any): UserRole => {
  // Logs pour debug
  console.log('Determining role for user:', user);

  // PRIORITÉ 1: Vérifier is_superuser en premier (le plus haut niveau)
  // Seuls les super admins ont is_superuser = true
  if (user.is_superuser === true) {
    console.log('User is SUPER_ADMIN (is_superuser=true)');
    return 'super_admin';
  }

  // PRIORITÉ 2: Vérifier is_staff pour les admins simples
  // Les admins ont is_staff = true mais is_superuser = false
  if (user.is_staff === true) {
    console.log('User is ADMIN (is_staff=true, is_superuser=false)');
    return 'admin';
  }

  // PRIORITÉ 3: Vérifier is_seller pour les vendeurs
  if (user.is_seller === true) {
    console.log('User is VENDOR (is_seller=true)');
    return 'vendor';
  }

  // Si user.role est défini explicitement, l'utiliser avec normalisation
  if (user.role) {
    const rawRole = user.role.toString().toLowerCase();
    console.log('User has explicit role:', rawRole);

    // Mapper les différentes valeurs possibles
    if (rawRole === 'super_admin' || rawRole === 'superuser' || rawRole === 'superadmin') {
      return 'super_admin';
    }
    if (rawRole === 'admin' || rawRole === 'staff') {
      return 'admin';
    }
    if (rawRole === 'vendor' || rawRole === 'seller' || rawRole === 'shop') {
      return 'vendor';
    }
    if (rawRole === 'client' || rawRole === 'customer' || rawRole === 'user') {
      return 'client';
    }
    // Si role est déjà un UserRole valide, le retourner
    if (['client', 'vendor', 'admin', 'super_admin'].includes(rawRole)) {
      return rawRole as UserRole;
    }
  }

  // Par défaut, c'est un client
  console.log('User is CLIENT (default)');
  return 'client';
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
      role: null,

      login: async (identifier: string, password: string, method: 'email' | 'phone' = 'email') => {
        set({ isLoading: true, error: null });

        try {
          // Préparer les données de connexion selon la méthode
          const loginData = method === 'phone'
            ? { phone: identifier, password }
            : { email: identifier, password };
          const response = await authService.login(loginData);
          console.log('Login Response:', response);

          if (response.error) {
            let errorMsg = response.error;
            if (typeof response.error === 'object' && response.error !== null) {
              errorMsg = (response.error as any).message || (response.error as any).error || JSON.stringify(response.error);
            }
            // Traduire les messages d'erreur courants en français
            const translatedMsg = translateErrorMessage(String(errorMsg));
            set({ error: translatedMsg, isLoading: false });
            return false;
          }

          if (response.data) {
            const responseData = response.data as any;

            // 1. Extraire et stocker le token
            const token = responseData.token || responseData.access_token || responseData.key;
            if (token) {
              apiClient.setToken(token);
            } else {
              console.error('No token found in login response', responseData);
            }

            // 2. Traiter l'utilisateur
            let user = responseData.user;

            // Si user complètement absent, tenter de récupérer via /me
            if (!user || !user.id) {
              try {
                const meResponse = await authService.getCurrentUser();
                if (meResponse.data) user = meResponse.data;
              } catch (e) { console.warn('Failed to fetch /me after login', e); }
            }

            if (user) {
              if (!user.id && user.user_id) user.id = user.user_id;
              const role = determineRole(user);

              clearSessionCaches();
              const normalizedUser = { ...user, role } as User;
              set({
                user: normalizedUser,
                role,
                isAuthenticated: true,
                isLoading: false,
                error: null,
              });
              if (normalizedUser.id) {
                identifyPostHogUser(String(normalizedUser.id), buildPostHogPersonProperties(normalizedUser, role));
              }
              analytics.userLoggedIn?.(method, role);
              return true;
            }
          }

          set({ error: 'Réponse de connexion invalide', isLoading: false });
          return false;
        } catch (error: any) {
          console.error('Login error:', error);

          // Ensure error is a string
          let errorMessage = 'Erreur de connexion';
          if (typeof error === 'string') {
            errorMessage = error;
          } else if (error instanceof Error) {
            errorMessage = error.message;
          } else if (error && typeof error === 'object') {
            // Handle { message, code } objects
            errorMessage = error.message || error.error || JSON.stringify(error);
          }

          // Traduire les messages d'erreur
          const translatedMsg = translateErrorMessage(errorMessage);

          set({
            error: translatedMsg,
            isLoading: false,
          });
          return false;
        }
      },

      register: async (data: any) => {
        set({ isLoading: true, error: null });
        try {
          const response = await authService.register(data);
          if (response.error) {
            let errorMsg = response.error;
            if (typeof response.error === 'object' && response.error !== null) {
              errorMsg = (response.error as any).message || (response.error as any).error || JSON.stringify(response.error);
            }
            // Traduire les messages d'erreur
            const translatedMsg = translateErrorMessage(String(errorMsg));
            set({ error: translatedMsg, isLoading: false });
            return false;
          }
          if (response.data) {
            const responseData = response.data as any;

            // ⚠️ Si l'OTP est requis (inscription avec téléphone),
            // ne PAS auto-login, juste signaler au composant
            if (responseData.requires_otp === true) {
              set({ isLoading: false, error: null });
              analytics.userSignedUp?.('phone', 'client', true);
              // Retourner 'requires_otp' pour que le composant puisse réagir
              return 'requires_otp';
            }

            // Cas standard : auto-login avec token
            const token = responseData.token || responseData.access_token;
            if (token) apiClient.setToken(token);

            // Extraire les données utilisateur (peut être dans response.data.user ou directement)
            const userFromResponse = responseData.user || responseData;
            const userData: any = {
              ...userFromResponse,
              id: userFromResponse.id || responseData.user_id,
            };
            const role = determineRole(userData);
            clearSessionCaches();
            const normalizedUser = { ...userData, role } as User;
            set({ user: normalizedUser, role, isAuthenticated: true, isLoading: false, error: null });
            if (normalizedUser.id) {
              identifyPostHogUser(String(normalizedUser.id), buildPostHogPersonProperties(normalizedUser, role));
            }
            analytics.userSignedUp?.(data?.phone && !data?.email ? 'phone' : 'email', role, false);
            return true;
          }
          // Si pas de data mais pas d'erreur non plus, considérer comme succès (compte créé)
          set({ isLoading: false, error: null });
          return true;
        } catch (error: any) {
          let errorMessage = "Erreur lors de l'inscription";
          if (typeof error === 'string') errorMessage = error;
          else if (error instanceof Error) errorMessage = error.message;
          else if (error && typeof error === 'object') errorMessage = (error as any).message || JSON.stringify(error);

          // Traduire les messages d'erreur
          const translatedMsg = translateErrorMessage(errorMessage);

          set({ error: translatedMsg, isLoading: false });
          return false;
        }
      },

      logout: async () => {
        try {
          await authService.logout();
        } catch (error) {
          console.error('Erreur lors de la déconnexion:', error);
        } finally {
          set({
            user: null,
            isAuthenticated: false,
            role: null,
            error: null,
          });
          clearSessionCaches();
          localStorage.removeItem('auth-storage'); // Nettoyer aussi le persist zustand si nécessaire
          resetPostHog();
        }
      },

      loadUser: async () => {
        if (!authService.isAuthenticated()) {
          clearSessionCaches();
          set({ user: null, isAuthenticated: false, role: null, isLoading: false });
          return;
        }

        const currentState = get();
        const hasHydratedUser = Boolean(currentState.isAuthenticated && currentState.user && currentState.role);
        if (!hasHydratedUser) {
          set({ isLoading: true });
        }

        try {
          const response = await authService.getCurrentUser();

          // Si 401 Unauthorized, le token est invalide -> Logout
          if (response.status === 401) {
            console.warn('Token invalide (401), déconnexion forcée.');
            await get().logout();
            return;
          }

          if (response.data) {
            const existingUser = get().user as any;
            const newData = response.data as any;
            const nextId = newData.id ?? newData.user_id;
            const sameUser = Boolean(
              existingUser?.id != null &&
              nextId != null &&
              String(existingUser.id) === String(nextId)
            );

            if (!sameUser && existingUser?.id != null) {
              clearSessionCaches();
            }

            // Respecter les valeurs renvoyées par le serveur, y compris les révocations
            // (is_superuser=false, is_staff=false, permissions=[]).
            const mergedUser: any = {
              ...newData,
              id: nextId,
              is_superuser: typeof newData.is_superuser === 'boolean'
                ? newData.is_superuser
                : (sameUser ? existingUser?.is_superuser === true : false),
              is_staff: typeof newData.is_staff === 'boolean'
                ? newData.is_staff
                : (sameUser ? existingUser?.is_staff === true : false),
              is_seller: typeof newData.is_seller === 'boolean'
                ? newData.is_seller
                : (sameUser ? existingUser?.is_seller === true : false),
              permissions: Array.isArray(newData.permissions)
                ? newData.permissions
                : (sameUser && Array.isArray(existingUser?.permissions) ? existingUser.permissions : []),
            };
            const role = determineRole(mergedUser);
            const prevPerms = JSON.stringify([...new Set(Array.isArray(existingUser?.permissions) ? existingUser.permissions : [])].sort());
            const nextPerms = JSON.stringify([...new Set(Array.isArray(mergedUser.permissions) ? mergedUser.permissions : [])].sort());
            if (
              !sameUser ||
              prevPerms !== nextPerms ||
              get().role !== role ||
              existingUser?.is_staff !== mergedUser.is_staff ||
              existingUser?.is_superuser !== mergedUser.is_superuser
            ) {
              clearSessionCaches();
            }
            set({
              user: { ...mergedUser, role } as User,
              role,
              isAuthenticated: true,
              isLoading: false,
            });
          } else {
            // Si erreur autre que 401, mais on a un token
            // On garde l'état actuel mais on arrête le loading
            set({ isLoading: false });
          }
        } catch (error) {
          // Erreur réseau ou autre
          console.error('Erreur loadUser:', error);
          set({ isLoading: false });
        }
      },

      clearError: () => set({ error: null }),

      getRole: () => get().role,

      hasRole: (role: UserRole) => get().role === role,

      isVendor: () => get().role === 'vendor',

      isAdmin: () => get().role === 'admin',

      isSuperAdmin: () => get().role === 'super_admin',
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
        role: state.role,
      }),
    }
  )
);
