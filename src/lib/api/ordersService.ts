/**
 * Service de gestion des commandes
 */

import { apiClient } from './apiClient';

export interface Order {
  id: number;
  customer: number;
  user: number;
  status: OrderStatus;
  payment_status?: PaymentStatus;
  shipping_address: number;
  total_amount: string;
  items: OrderItem[];
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: number;
  product: {
    id: number;
    name: string;
    slug: string;
    description?: string;
    base_price: string;
    store: {
      id: number;
      name: string;
      slug: string;
      description?: string;
    };
    category: {
      id: number;
      name: string;
      slug: string;
      parent: number | null;
      children: any[];
    };
    media: Array<{ image_url?: string }>;
  };
  quantity: number;
  unit_price: string;
  variant?: string;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'refunded';

export interface ShippingAddressData {
  full_name: string;
  phone: string;
  email?: string;
  commune: string;
  quartier: string;
  address_details?: string;
  country: string;
}

export interface CreateOrderData {
  shipping_address_id?: number;
  shipping_address?: ShippingAddressData;
  items: Array<{
    product_id: number;
    quantity: number;
    variant_id?: number;
  }>;
  payment_method?: string;
  notes?: string;
  coupon_code?: string;
  order_source?: 'website' | 'mobile' | 'whatsapp' | 'admin';
  /** Si true, persiste l'adresse dans le carnet (dédupliquée côté backend). */
  save_address?: boolean;
}

export interface OrderRequestOptions {
  idempotencyKey?: string;
}

function buildOrderRequestOptions(options?: OrderRequestOptions): RequestInit | undefined {
  const key = options?.idempotencyKey?.trim();
  return key ? { headers: { 'Idempotency-Key': key } } : undefined;
}

export interface OrderStatusCounts {
  all: number;
  pending: number;
  processing: number;
  shipped: number;
  delivered: number;
  cancelled: number;
}

export interface OrdersListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: Order[];
  status_counts?: OrderStatusCounts;
}

export const ordersService = {
  /**
   * Récupérer les commandes (endpoint principal)
   * Le backend filtre automatiquement selon l'utilisateur connecté
   */
  async getOrders() {
    return apiClient.get<Order[] | OrdersListResponse>('/api/orders');
  },

  /**
   * Récupérer les commandes du client connecté
   */
  async getMyOrders() {
    return apiClient.get<Order[]>('/api/orders');
  },

  /**
   * Récupérer une commande par ID
   */
  async getOrder(id: number) {
    return apiClient.get<Order>(`/api/orders/${id}`);
  },

  /**
   * Récupérer le reçu de paiement d'une commande
   */
  async getOrderReceipt(id: number) {
    return apiClient.get<any>(`/api/orders/${id}/receipt`);
  },

  /**
   * Télécharger la facture ou le reçu de paiement au format PDF
   */
  async downloadOrderReceiptPdf(id: number) {
    return apiClient.getBlob(`/api/orders/${id}/receipt/pdf`);
  },

  /**
   * Récupérer les commandes du vendeur (pour sa boutique)
   */
  async getVendorOrders(params?: {
    page?: number;
    status?: OrderStatus;
    search?: string;
  }) {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.status) queryParams.append('status', params.status);
    if (params?.search) queryParams.append('search', params.search);

    const endpoint = `/api/vendor/orders${queryParams.toString() ? `?${queryParams}` : ''}`;
    return apiClient.get<Order[] | OrdersListResponse>(endpoint);
  },

  /**
   * Créer une nouvelle commande (checkout).
   *
   * La commande contient toujours un SNAPSHOT de l'adresse (le backend copie
   * les champs shipping_* dans la commande). On n'enregistre donc l'adresse
   * dans le carnet QUE si l'utilisateur l'a explicitement demandé
   * (save_address). La déduplication est garantie côté backend.
   */
  async createOrder(data: CreateOrderData, options?: OrderRequestOptions) {
    let shippingAddressId = data.shipping_address_id;

    // Persister l'adresse uniquement si demandé (et pas déjà un id fourni).
    if (data.save_address && data.shipping_address && !shippingAddressId) {
      const addressResponse = await apiClient.post<{ id: number }>('/api/customers/addresses', {
        full_name: data.shipping_address.full_name,
        phone: data.shipping_address.phone,
        email: data.shipping_address.email || '',
        commune: data.shipping_address.commune,
        quartier: data.shipping_address.quartier,
        address_details: data.shipping_address.address_details || '',
        country: data.shipping_address.country || 'Mali',
        line1: `${data.shipping_address.quartier}, ${data.shipping_address.commune}`,
        city: 'Bamako',
        postal_code: '00000',
        is_default: true,
      });
      // Échec non bloquant : la commande peut utiliser l'adresse brute en snapshot.
      if (!addressResponse.error) {
        shippingAddressId = addressResponse.data?.id;
      }
    }

    // La commande accepte soit l'id (carnet) soit l'adresse brute (snapshot).
    // Le serveur calcule seul la livraison et les totaux.
    const orderData: Record<string, unknown> = {
      items: data.items,
      payment_method: data.payment_method || 'cash_on_delivery',
      order_source: data.order_source ?? 'website',
    };
    if (data.notes) {
      orderData.notes = data.notes;
    }
    if (data.coupon_code) {
      orderData.coupon_code = data.coupon_code;
    }
    if (shippingAddressId) {
      orderData.shipping_address_id = shippingAddressId;
    } else if (data.shipping_address) {
      orderData.shipping_address = data.shipping_address;
    } else {
      return { data: null, error: 'Adresse de livraison requise', status: 400 };
    }

    return apiClient.post<Order>('/api/orders', orderData, buildOrderRequestOptions(options));
  },

  /**
   * Créer une commande via WhatsApp (sans adresse de livraison obligatoire)
   * L'admin pourra mettre à jour les détails plus tard
   */
  async createWhatsAppOrder(
    data: {
      items: Array<{ product_id: number; quantity: number; variant_id?: number }>;
      customer_name?: string;
      customer_phone?: string;
      delivery_fee?: number;
      notes?: string;
      order_source?: 'website' | 'mobile' | 'whatsapp' | 'admin';
    },
    options?: OrderRequestOptions,
  ) {
    const orderData: Record<string, unknown> = {
      items: data.items,
      payment_method: 'cash_on_delivery',
      notes: data.notes || 'Commande passée via WhatsApp',
      order_source: data.order_source ?? 'website',
    };
    if (data.delivery_fee !== undefined) {
      orderData.delivery_fee = data.delivery_fee;
    }
    if (data.customer_name?.trim()) {
      orderData.customer_name = data.customer_name.trim();
    }
    if (data.customer_phone?.trim()) {
      orderData.customer_phone = data.customer_phone.trim();
    }

    return apiClient.post<Order>('/api/orders/whatsapp', orderData, buildOrderRequestOptions(options));
  },

  /**
   * Créer une commande WhatsApp en tant qu'invité (pas besoin d'être connecté)
   */
  async createGuestWhatsAppOrder(
    data: {
      items: Array<{ product_id: number; quantity: number; variant_id?: number }>;
      customer_name: string;
      customer_phone: string;
      delivery_fee?: number;
      notes?: string;
      order_source?: 'website' | 'mobile' | 'whatsapp' | 'admin';
    },
    options?: OrderRequestOptions,
  ) {
    try {
      const payload: Record<string, unknown> = {
        items: data.items,
        customer_name: data.customer_name.trim(),
        customer_phone: data.customer_phone,
        notes: data.notes || 'Commande passée via WhatsApp (invité)',
        order_source: data.order_source ?? 'website',
      };
      if (data.delivery_fee !== undefined) {
        payload.delivery_fee = data.delivery_fee;
      }

      const res = await apiClient.post<any>(
        '/api/orders/whatsapp-guest',
        payload,
        buildOrderRequestOptions(options),
      );

      if (res.error) {
        return { data: null, error: res.error, status: res.status };
      }
      if (res.data?.success === false) {
        return { data: null, error: res.data?.message || 'Impossible de créer la demande', status: res.status };
      }
      return {
        data: res.data?.data !== undefined ? res.data.data : res.data,
        error: null,
        status: res.status,
      };
    } catch (error: any) {
      return { data: null, error: error.message || 'Erreur réseau', status: 500 };
    }
  },

  /**
   * Modifier les articles d'une commande (Admin uniquement)
   */
  async updateOrderItems(orderId: number, data: {
    items: Array<{ product_id: number; quantity: number; variant_id?: number }>;
    delivery_fee?: number;
    customer_notes?: string;
    shipping_full_name?: string;
    shipping_phone?: string;
    shipping_commune?: string;
    shipping_quartier?: string;
    shipping_address_details?: string;
  }) {
    return apiClient.put<Order>(`/api/orders/${orderId}/items`, data);
  },

  // ========== ADMIN ENDPOINTS ==========

  /**
   * Récupérer toutes les commandes (Admin/SuperAdmin)
   * Note: Le backend actuel filtre par utilisateur, donc les admins voient leurs propres commandes
   * TODO: Le backend doit être modifié pour permettre aux admins de voir toutes les commandes
   */
  async getAllOrdersAdmin(params?: {
    page?: number;
    page_size?: number;
    status?: OrderStatus;
    search?: string;
    store_id?: number;
    product_id?: number;
    hide_cancelled?: boolean;
  }) {
    try {
      const queryParams = new URLSearchParams();
      if (params?.page) queryParams.append('page', params.page.toString());
      if (params?.page_size) queryParams.append('page_size', params.page_size.toString());
      if (params?.status) queryParams.append('status', params.status);
      if (params?.search) queryParams.append('search', params.search);
      if (params?.store_id) queryParams.append('store_id', params.store_id.toString());
      if (params?.hide_cancelled) queryParams.append('hide_cancelled', 'true');

      const endpoint = `/api/orders/${queryParams.toString() ? `?${queryParams}` : ''}`;
      const response = await apiClient.get<OrdersListResponse | Order[]>(endpoint);

      if (response.error) {
        return {
          data: undefined,
          error: response.error,
          status: response.status,
        };
      }

      // Gérer les deux formats de réponse
      if (Array.isArray(response.data)) {
        return {
          data: {
            count: response.data.length,
            next: null,
            previous: null,
            results: response.data
          },
          error: undefined,
          status: response.status
        };
      }
      return { data: response.data, error: undefined, status: response.status };
    } catch (error: any) {
      if (import.meta.env.DEV) {
        console.error('Erreur getAllOrdersAdmin:', error);
      }
      return {
        data: undefined,
        error: error?.message || 'Erreur lors du chargement des commandes',
        status: error.response?.status || 500
      };
    }
  },

  /**
   * Transférer une commande vers une autre boutique (Admin/SuperAdmin)
   */
  async transferOrder(orderId: number, newStoreId: number, reason: string) {
    try {
      const response = await apiClient.post<Order>(`/api/orders/${orderId}/transfer`, {
        new_store_id: newStoreId,
        reason: reason
      });
      return { data: response.data, status: response.status };
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Erreur lors du transfert de la commande');
    }
  },

  /**
   * Récupérer une commande par ID (Admin)
   */
  async getOrderAdmin(id: number) {
    try {
      const response = await apiClient.get<Order>(`/api/orders/${id}/`);
      if (response.error) {
        throw new Error(response.error);
      }
      return { data: response.data, status: response.status };
    } catch (error: any) {
      throw new Error(error?.message || error.response?.data?.message || 'Erreur lors de la récupération de la commande');
    }
  },

  /**
   * Mettre à jour le statut d'une commande (Admin)
   */
  async updateOrderStatus(id: number, status: OrderStatus) {
    try {
      const response = await apiClient.patch<Order>(`/api/orders/${id}/`, { status });
      return { data: response.data, status: response.status };
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Erreur lors de la mise à jour de la commande');
    }
  },

  /**
   * Annuler une commande (Admin)
   */
  async cancelOrder(id: number) {
    try {
      const response = await apiClient.post<Order>(`/api/orders/${id}/cancel`, {});
      return { data: response.data, status: response.status };
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Erreur lors de l\'annulation de la commande');
    }
  },

  /**
   * Annuler une commande (Client - pour commandes en attente)
   */
  async cancelMyOrder(id: number) {
    try {
      const response = await apiClient.post<Order>(`/api/orders/${id}/cancel`, {});
      return { data: response.data, status: response.status };
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Erreur lors de l\'annulation de la commande');
    }
  },
};
