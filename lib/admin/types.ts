import type { ProductFulfillmentType } from "@/lib/product-fulfillment";
import type { ProductPublicationStatus } from "@/lib/product-publication";
import type { ProductVisibility } from "@/lib/product-visibility";
import type { ProductQuantityPriceTier } from "@/lib/product-quantity-pricing";

export type AdminTab =
  | "products"
  | "categories"
  | "colors"
  | "materials"
  | "promotions"
  | "orders"
  | "withdrawals"
  | "blog"
  | "events"
  | "wishes"
  | "subscribers"
  | "content"
  | "faq"
  | "seo"
  | "announcements";

export type SubscriptionTopic = "blog" | "products" | "events";

export type CategoryType = "product" | "occasion" | "material";

export type DiscountCouponRow = {
  id: string;
  code: string;
  discount_percentage: number;
  is_active: boolean;
  used_at: string | null;
  used_order_id: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
};

export type NewsletterSubscriberRow = {
  id: string;
  email: string;
  topics: SubscriptionTopic[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type WishTemplateRow = {
  id: string;
  title: string;
  body: string;
  is_active: boolean;
  sort_order: number;
};

export type WishTemplateOccasionRow = {
  wish_template_id: string;
  category_id: string;
};

export type ProductWishTemplateRow = {
  product_id: string;
  wish_template_id: string;
  sort_order: number;
};

export type ProductPersonalizationFieldRow = {
  id: string;
  product_id: string;
  label: string;
  field_key: string;
  field_type: "text" | "textarea" | "date" | "file";
  placeholder: string | null;
  max_length: number;
  price_delta: number;
  is_required: boolean;
  allows_wish_templates: boolean;
  sort_order: number;
};

export type BlogCategoryRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type BlogPostRow = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  image_url: string | null;
  category: string | null;
  blog_category_id?: string | null;
  blog_category?: BlogCategoryRow | null;
  author: string | null;
  read_minutes: number | null;
  is_featured: boolean;
  is_popular: boolean;
  cta_link_label: string | null;
  cta_category_id: string | null;
  recommendation_title: string | null;
  recommendation_description: string | null;
  is_published: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type BlogPostProductRow = {
  blog_post_id: string;
  product_id: string;
  sort_order: number;
};

export type EventRow = {
  maps_url?: string | null;
  registration_settings?: import("@/lib/events/registration-config").EventRegistrationSettings | Record<string, never>;
  gallery_images?: import("@/lib/events/registration-config").EventPhoto[];
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  image_url: string | null;
  event_type: string | null;
  audience: string | null;
  format: string | null;
  price: number | null;
  capacity: number | null;
  available_spots: number | null;
  age_group: string | null;
  address: string | null;
  duration_minutes: number | null;
  includes_text: string | null;
  materials_text: string | null;
  host_name: string | null;
  cancellation_policy: string | null;
  registration_url: string | null;
  location: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
};

export type EventGalleryImageRow = {
  id: string;
  image_url: string;
  alt_text: string | null;
  sort_order: number;
  is_published: boolean;
  created_at: string;
};

export type EventRegistrationRow = {
  participants?: import("@/lib/events/registration-config").EventParticipant[];
  registration_answers?: import("@/lib/events/registration-config").EventAnswer[];
  total_amount?: number | null;
  id: string;
  event_id: string;
  full_name: string;
  phone: string;
  email: string | null;
  participant_count: number;
  note: string | null;
  status: "new" | "confirmed" | "cancelled";
  created_at: string;
  updated_at: string;
};

export type ProductRow = {
  id: string;
  slug: string;
  product_code: string;
  name: string;
  subtitle: string | null;
  heading_subtitle: string | null;
  description: string | null;
  additional_info: string | null;
  fulfillment_note: string | null;
  personalization_info: string | null;
  dimensions_materials: string | null;
  ordering_info: string | null;
  price: number;
  image_url: string | null;
  is_customizable: boolean;
  is_sold_out: boolean;
  show_quantity_selector?: boolean;
  /** When false, discount coupons skip this product. Default true. */
  promo_code_eligible?: boolean;
  quantity_price_tiers?: ProductQuantityPriceTier[] | null;
  fulfillment_type?: ProductFulfillmentType;
  stock_quantity?: number | null;
  card_badge?: string | null;
  primary_category_id?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  og_title?: string | null;
  og_description?: string | null;
  status?: ProductPublicationStatus;
  visibility?: ProductVisibility;
  show_ready_product_cta?: boolean;
  ready_product_cta_label?: string | null;
  ready_product_cta_product_id?: string | null;
  personalization_open_by_default?: boolean | null;
  catalog_sort_order?: number;
  created_at?: string;
};

export type ProductImageRow = {
  id: string;
  product_id: string;
  image_url: string;
  alt_text: string | null;
  sort_order: number;
  is_primary: boolean;
};

export type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  category_type: CategoryType;
  parent_id: string | null;
  image_url: string | null;
  image_alt: string | null;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  show_on_home: boolean;
  is_visible?: boolean;
  home_sort_order: number;
  card_description: string | null;
  hero_description: string | null;
  listing_heading: string | null;
  intro_text: string | null;
  seo_body: string | null;
  meta_title: string | null;
  meta_description: string | null;
  og_title: string | null;
  og_description: string | null;
  robots_index: boolean | null;
};

export type ProductCategoryRow = {
  product_id: string;
  category_id: string;
};

export type HomeFeaturedProductRow = {
  product_id: string;
  sort_order: number;
};

export type RelatedProductRow = {
  product_id: string;
  related_product_id: string;
  sort_order: number;
};

export type CategoryRelatedCategoryRow = {
  category_id: string;
  related_category_id: string;
  sort_order: number;
};

export type ColorGroupRow = {
  id: string;
  key: string;
  label: string;
};

export type ColorOptionRow = {
  id: string;
  group_id: string;
  name: string;
  hex: string | null;
  sort_order: number | null;
  is_active: boolean;
};

/** Visual variant row (DB table still named product_materials). */
export type ProductMaterialRow = {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  /** Present after product_variant_groups.sql; Stage 1 UI treats missing as Материал. */
  group_id?: string | null;
  /** small | medium | large; default medium = current 2/row storefront. */
  display_size?: string | null;
};

export type ProductVariantGroupRow = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ProductColorFieldRow = {
  id: string;
  product_id: string;
  group_id: string;
  label: string;
  enabled: boolean;
  min_select: number;
  max_select: number;
  sort_order: number;
  selection_mode?: string | null;
  required_total_quantity?: number | null;
};

export type ProductColorFieldOptionRow = {
  field_id: string;
  color_option_id: string;
};

export type ProductDraftColorField = {
  label: string;
  groupId: string;
  minSelect: number;
  maxSelect: number;
  optionIds: string[];
  selectionMode?: "choice" | "quantity";
  requiredTotalQuantity?: number | null;
};

export type ProductDraftPersonalizationField = {
  label: string;
  key: string;
  type: "text" | "textarea" | "date" | "file";
  placeholder: string;
  maxLength: number;
  priceDelta: number;
  required: boolean;
  allowsWishTemplates: boolean;
};

export type ProductCreateDraft = {
  name: string;
  slug: string;
  subtitle: string;
  headingSubtitle: string;
  description: string;
  additionalInfo: string;
  personalizationInfo: string;
  dimensionsMaterials: string;
  orderingInfo: string;
  fulfillmentNote: string;
  price: string;
  isCustomizable: boolean;
  isSoldOut: boolean;
  showQuantitySelector: boolean;
  /** Default true — discount coupons apply unless admin unchecks. */
  promoCodeEligible: boolean;
  quantityPriceTiers: ProductQuantityPriceTier[];
  fulfillmentType: ProductFulfillmentType;
  stockQuantity: number | null;
  cardBadge: string;
  categoryIds: string[];
  primaryCategoryId: string | null;
  colorFields: ProductDraftColorField[];
  personalizationFields: ProductDraftPersonalizationField[];
  wishTemplateIds: string[];
  optionGroups?: ProductDraftOptionGroup[];
  publicationStatus: ProductPublicationStatus;
  visibility: ProductVisibility;
};

export type ParsedColorField = {
  label: string;
  groupId: string;
  minSelect: number;
  maxSelect: number;
  optionIds: string[];
  sortOrder: number;
  selectionMode: "choice" | "quantity";
  requiredTotalQuantity: number | null;
};

export type ParsedPersonalizationField =
  ProductDraftPersonalizationField & {
    sortOrder: number;
  };

export type ProductOptionGroupRow = {
  id: string;
  product_id: string;
  name: string;
  key: string;
  input_type: "single" | "multiple" | "text" | "textarea" | "date";
  is_required: boolean;
  min_select: number;
  max_select: number;
  sort_order: number;
  is_active: boolean;
  pricing_mode: string;
  depends_on_option_id: string | null;
  placeholder: string | null;
  max_length: number | null;
  text_price_delta: number;
  image_display_size?: string | null;
};

export type ProductOptionValueRow = {
  id: string;
  group_id: string;
  label: string;
  key: string;
  price_delta: number;
  is_default: boolean;
  is_active: boolean;
  is_sold_out: boolean;
  image_url: string | null;
  material_id?: string | null;
  sku: string | null;
  sort_order: number;
};

export type ParsedOptionValue = {
  id: string | null;
  label: string;
  key: string;
  priceDelta: number;
  isDefault: boolean;
  isActive: boolean;
  isSoldOut: boolean;
  imageUrl?: string | null;
  materialId?: string | null;
  sku: string | null;
  sortOrder: number;
};

export type ParsedOptionGroup = {
  id: string | null;
  name: string;
  key: string;
  inputType: "single" | "multiple" | "text" | "textarea" | "date";
  imageDisplaySize: "small" | "medium" | "large";
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  isActive: boolean;
  pricingMode: "delta";
  dependsOnOptionId: string | null;
  placeholder: string | null;
  maxLength: number | null;
  textPriceDelta: number;
  values: ParsedOptionValue[];
};

export type ProductDraftOptionGroup = ParsedOptionGroup;
