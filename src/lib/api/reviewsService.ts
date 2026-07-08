/**
 * Service pour la gestion des avis
 */

import { apiClient } from './apiClient';

export interface Review {
  id: number;
  user: {
    id: number;
    name: string;
    email: string;
    avatar?: string;
  };
  product?: {
    id: number;
    name: string;
    image?: string;
  };
  shop?: {
    id: number;
    name: string;
  };
  rating: number;
  comment: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  helpful_count: number;
}

export interface ReviewFilters {
  status?: string;
  rating?: number;
  product_id?: number;
  shop_id?: number;
  page?: number;
  limit?: number;
}

export const reviewsService = {
  /**
   * Get all reviews (admin)
   */
  async getAllReviews(filters?: ReviewFilters) {
    const params = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') params.append('status', filters.status);
    if (filters?.rating) params.append('rating', filters.rating.toString());
    if (filters?.product_id) params.append('product_id', filters.product_id.toString());
    if (filters?.shop_id) params.append('shop_id', filters.shop_id.toString());
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());

    return await apiClient.get<{ results: Review[]; count: number }>(`/api/reviews/admin/list?${params.toString()}`);
  },

  /**
   * Get reviews for a product
   */
  async getProductReviews(productId: number) {
    return await apiClient.get<{ results: Review[]; count: number }>(`/api/reviews?product_id=${productId}`);
  },

  /**
   * Get reviews for a shop
   */
  async getShopReviews(shopId: number) {
    return await apiClient.get<{ results: Review[]; count: number }>(`/api/reviews?shop_id=${shopId}`);
  },

  /**
   * Create review for a product
   */
  async createProductReview(productId: number, rating: number, comment?: string) {
    return await apiClient.post(`/api/reviews/product`, { product_id: productId, rating, comment });
  },

  /**
   * Create review for a shop
   */
  async createShopReview(shopId: number, rating: number, comment?: string) {
    return await apiClient.post(`/api/reviews/shop`, { store_id: shopId, rating, comment });
  },

  /**
   * Approve a review
   */
  async approveReview(id: number, note?: string) {
    return await apiClient.patch(`/api/reviews/admin/${id}/approve`, { note });
  },

  /**
   * Reject a review
   */
  async rejectReview(id: number, reason?: string) {
    return await apiClient.patch(`/api/reviews/admin/${id}/reject`, { note: reason });
  },

  /**
   * Delete a review (client)
   */
  async deleteReview(id: number) {
    return await apiClient.delete(`/api/reviews/${id}`);
  },

  /**
   * Delete a review (admin)
   */
  async deleteReviewAdmin(id: number) {
    return await apiClient.delete(`/api/reviews/admin/${id}`);
  },

  /**
   * Get review stats (admin)
   */
  async getStats() {
    return await apiClient.get<{
      success: boolean;
      total: number;
      pending: number;
      approved: number;
      rejected: number;
      average_rating: number;
    }>('/api/reviews/admin/stats');
  },
};
