import {
  Branch,
  CategoryId,
  CustomerReview,
  LoyaltySettings,
  MenuItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from '../types';

export const BRAND = {
  name: 'مطعم جيت بوئتك',
  shortName: 'جيت بوئتك',
  englishName: 'Get Boatk',
  tagline: 'الطعم الدمشقي الفاخر... من قلب الشام لبابك',
  taglineEn: 'Authentic Damascene Taste... From Damascus to Your Door',
  since: '1982',
  hotline: '17514',
  whatsappDisplay: '+20 122 922 2208',
  whatsappDigits: '201229222208',
  googleMapsListingUrl: 'https://maps.app.goo.gl/ZDegsnCyxM7vamMAA',
  googleMapsPlaceName: 'مطعم جيت بوئتك وسط البلد',
  googleMapsPlaceNameEn: 'Get Boatk Restaurant — Downtown',
  googleRating: 5.0,
  vodafoneCashNumber: '01034285561',
  instaPayNumber: '01553813697',
  adminOwnerEmail: 'khaledalnimr2212003@gmail.com',
};

export const BRAND_LOGO = '/src/assets/images/logo_getboatk_1796747215991.jpg';
export const HERO_IMAGE = '/src/assets/images/hero_shawarma_feast_1796747216581.jpg';

export const CATEGORY_IMAGES: Record<CategoryId, string> = {
  shawarma: '/src/assets/images/cat_shawarma_arabi_1796747215723.jpg',
  western: '/src/assets/images/cat_western_crispy_1796747215849.jpg',
  maria: '/src/assets/images/cat_maria_saj_1796747217059.jpg',
  offers: '/src/assets/images/cat_family_tray_1796747217054.jpg',
  sides: '/src/assets/images/hero_shawarma_feast_1796747216581.jpg',
};

export const DEFAULT_LOYALTY_SETTINGS: LoyaltySettings = {
  reward_type: 'free_meal',
  reward_item_id: 'sh-arabi-chicken-single',
  is_active: true,
  orders_needed: 5,
};

export const CATEGORIES: {
  id: CategoryId;
  name: string;
  nameEn: string;
  subtitle: string;
  subtitleEn: string;
}[] = [
  {
    id: 'shawarma',
    name: 'الشاورما السوري',
    nameEn: 'Syrian Shawarma',
    subtitle: 'سيخ دمشقي على الفحم وخبز الصاج',
    subtitleEn: 'Damascene charcoal spit & toasted saj bread',
  },
  {
    id: 'western',
    name: 'الغربي',
    nameEn: 'Western Grills & Crispy',
    subtitle: 'كريسبي، إسكالوب، وشيش طاووق',
    subtitleEn: 'Crispy chicken, escalope, and shish tawook',
  },
  {
    id: 'maria',
    name: 'الماريا',
    nameEn: 'Maria Saj',
    subtitle: 'صاج محمص محشو بالجبنة الموتزاريلا',
    subtitleEn: 'Toasted saj stuffed with melted mozzarella',
  },
  {
    id: 'offers',
    name: 'صواني وعروض اللمة',
    nameEn: 'Family Trays & Offers',
    subtitle: 'صواني عائلية متكاملة للمات الكبيرة',
    subtitleEn: 'Complete family feasts for big gatherings',
  },
  {
    id: 'sides',
    name: 'المقبلات والجانبيات',
    nameEn: 'Sides & Extras',
    subtitle: 'بطاطس سوري وثومية دمشقية أصلية',
    subtitleEn: 'Syrian fries & authentic Damascene garlic toum',
  },
];

export const MENU_ITEMS: MenuItem[] = [
  // الشاورما السوري (6)
  {
    id: 'sh-chicken-sandwich',
    name: 'شاورما دجاج سوري (ساندوتش فرط)',
    nameEn: 'Syrian Chicken Shawarma Wrap',
    desc: 'شاورما دجاج متبلة على الطريقة الدمشقية، خبز صاج محمص، ثومية أصلية ومخلل خيار.',
    descEn: 'Damascene spiced chicken shawarma wrapped in toasted saj bread with toum & pickles.',
    price: 75,
    cost: 42,
    category: 'shawarma',
    unit: 'ساندوتش',
    unitEn: 'Sandwich',
    popular: true,
    sort: 1,
  },
  {
    id: 'sh-beef-sandwich',
    name: 'شاورما لحم دمشقي (ساندوتش)',
    nameEn: 'Damascene Beef Shawarma Wrap',
    desc: 'شرائح لحم بقري متبل بالبهارات الشامية مع طحينة، بقدونس، بصل بالسماق ومخلل.',
    descEn: 'Spiced beef shawarma slices with tahini, parsley, sumac onions, and pickles.',
    price: 95,
    cost: 56,
    category: 'shawarma',
    unit: 'ساندوتش',
    unitEn: 'Sandwich',
    popular: true,
    sort: 2,
  },
  {
    id: 'sh-arabi-chicken-single',
    name: 'وجبة عربي دجاج سنجل',
    nameEn: 'Arabi Chicken Shawarma Meal (Single)',
    desc: '٦ قطع شاورما دجاج صاج مقطعة ومحمصة، بطاطس مقرمشة، ثومية، كول سلو ومخلل.',
    descEn: '6 toasted saj chicken shawarma pieces, crispy fries, toum, coleslaw, and pickles.',
    price: 130,
    cost: 74,
    category: 'shawarma',
    unit: 'وجبة',
    unitEn: 'Meal',
    popular: true,
    sort: 3,
  },
  {
    id: 'sh-arabi-chicken-double',
    name: 'وجبة عربي دجاج دبل',
    nameEn: 'Arabi Chicken Shawarma Meal (Double)',
    desc: '١٢ قطعة شاورما دجاج صاج مع بطاطس حجم عائلي، ٢ ثومية، كول سلو ومخلل شامي.',
    descEn: '12 toasted saj chicken shawarma pieces, family fries, 2 toum cups, coleslaw & pickles.',
    price: 175,
    cost: 102,
    category: 'shawarma',
    unit: 'وجبة',
    unitEn: 'Meal',
    sort: 4,
  },
  {
    id: 'sh-arabi-beef-single',
    name: 'وجبة عربي لحم سنجل',
    nameEn: 'Arabi Beef Shawarma Meal (Single)',
    desc: '٦ قطع شاورما لحم دمشقية، بطاطس، طحينة، بصل بالسماق ومخلل لفت وخيار.',
    descEn: '6 Damascene beef shawarma pieces, fries, tahini, sumac onions & pickled turnips.',
    price: 165,
    cost: 98,
    category: 'shawarma',
    unit: 'وجبة',
    unitEn: 'Meal',
    sort: 5,
  },
  {
    id: 'sh-arabi-beef-double',
    name: 'وجبة عربي لحم دبل',
    nameEn: 'Arabi Beef Shawarma Meal (Double)',
    desc: '١٢ قطعة شاورما لحم فاخرة، بطاطس سوبر، ٢ طحينة، سلطة ومخللات شامية.',
    descEn: '12 premium beef shawarma pieces, super fries, 2 tahini cups, salad & Syrian pickles.',
    price: 215,
    cost: 130,
    category: 'shawarma',
    unit: 'وجبة',
    unitEn: 'Meal',
    sort: 6,
  },

  // الغربي (7)
  {
    id: 'ws-crispy-sandwich',
    name: 'ساندوتش كريسبي دجاج',
    nameEn: 'Crispy Chicken Sandwich',
    desc: 'صدور دجاج مقرمشة بتتبيلة خاصة، خس، شيدر، صوص كوكتيل وخبز صاج أو كيزر.',
    descEn: 'Crunchy marinated chicken strips, lettuce, cheddar, cocktail sauce on saj or bun.',
    price: 85,
    cost: 48,
    category: 'western',
    unit: 'ساندوتش',
    unitEn: 'Sandwich',
    popular: true,
    sort: 7,
  },
  {
    id: 'ws-crispy-meal',
    name: 'وجبة كريسبي دجاج',
    nameEn: 'Crispy Chicken Meal',
    desc: '٤ قطع كريسبي مقرمشة، أرز بسمتي أو بطاطس، كول سلو، ثومية وخبز محمص.',
    descEn: '4 crunchy chicken strips, basmati rice or fries, coleslaw, toum, and toasted bread.',
    price: 140,
    cost: 80,
    category: 'western',
    unit: 'وجبة',
    unitEn: 'Meal',
    sort: 8,
  },
  {
    id: 'ws-escalope-sandwich',
    name: 'ساندوتش إسكالوب بانيه',
    nameEn: 'Chicken Escalope Sandwich',
    desc: 'فيليه دجاج بانيه ذهبي مع خس، طماطم، مخلل وصوص مايونيز بالثوم.',
    descEn: 'Golden breaded chicken fillet with lettuce, tomato, pickles, and garlic mayo.',
    price: 90,
    cost: 52,
    category: 'western',
    unit: 'ساندوتش',
    unitEn: 'Sandwich',
    sort: 9,
  },
  {
    id: 'ws-escalope-meal',
    name: 'وجبة إسكالوب بانيه',
    nameEn: 'Chicken Escalope Meal',
    desc: 'قطعتان إسكالوب دجاج ذهبي مقرمش، بطاطس مقلية، كول سلو، ثومية وخبز.',
    descEn: '2 golden crispy chicken escalope fillets, fries, coleslaw, toum, and bread.',
    price: 150,
    cost: 86,
    category: 'western',
    unit: 'وجبة',
    unitEn: 'Meal',
    sort: 10,
  },
  {
    id: 'ws-shish-sandwich',
    name: 'ساندوتش شيش طاووق',
    nameEn: 'Shish Tawook Sandwich',
    desc: 'مكعبات صدور دجاج مشوية على الجريل بتتبيلة الليمون والزعتر مع ثومية ومخلل.',
    descEn: 'Chargrilled lemon & thyme chicken cubes with authentic garlic toum & pickles.',
    price: 95,
    cost: 54,
    category: 'western',
    unit: 'ساندوتش',
    unitEn: 'Sandwich',
    sort: 11,
  },
  {
    id: 'ws-shish-meal',
    name: 'وجبة شيش طاووق',
    nameEn: 'Shish Tawook Meal',
    desc: 'أسياخ شيش طاووق مشوية مع أرز مبهر أو بطاطس، ثومية، كول سلو وخضار مشوي.',
    descEn: 'Grilled shish tawook skewers with spiced rice or fries, toum, coleslaw & grilled veggies.',
    price: 155,
    cost: 88,
    category: 'western',
    unit: 'وجبة',
    unitEn: 'Meal',
    sort: 12,
  },
  {
    id: 'ws-mexico-spicy',
    name: 'ميكسيكو دجاج سبايسي',
    nameEn: 'Spicy Chicken Mexico Meal',
    desc: 'شرائح دجاج مشوية مع فلفل ألوان، ذرة حلوة، هلابينو، جبنة شيدر وصوص سبايسي.',
    descEn: 'Grilled chicken strips with bell peppers, sweet corn, jalapeños, cheddar & spicy sauce.',
    price: 145,
    cost: 82,
    category: 'western',
    unit: 'وجبة',
    unitEn: 'Meal',
    popular: true,
    sort: 13,
  },

  // الماريا (2)
  {
    id: 'mr-chicken',
    name: 'ماريا شاورما دجاج',
    nameEn: 'Chicken Shawarma Maria',
    desc: 'طبقتان من خبز الصاج المحمص بالزبدة، شاورما دجاج، جبنة موتزاريلا سايحة ومخلل.',
    descEn: 'Double butter-toasted saj stuffed with chicken shawarma, melted mozzarella & pickles.',
    price: 120,
    cost: 68,
    category: 'maria',
    unit: 'طلب',
    unitEn: 'Order',
    popular: true,
    sort: 14,
  },
  {
    id: 'mr-beef',
    name: 'ماريا شاورما لحم',
    nameEn: 'Beef Shawarma Maria',
    desc: 'صاج مقرمش محشو بشاورما اللحم الدمشقي وجبنة الموتزاريلا السايحة والطحينة.',
    descEn: 'Crispy saj filled with Damascene beef shawarma, melted mozzarella & tahini.',
    price: 145,
    cost: 86,
    category: 'maria',
    unit: 'طلب',
    unitEn: 'Order',
    sort: 15,
  },

  // صواني وعروض اللمة (2)
  {
    id: 'of-lamma-tray',
    name: 'صينية اللمة السورية',
    nameEn: 'Syrian Gathering Tray',
    desc: 'تكفي ٤–٥ أفراد: ١٨ قطعة عربي دجاج ولحم، قطع كريسبي، بطاطس، ثومية، كول سلو ومخلل.',
    descEn: 'Serves 4–5: 18 Arabi chicken & beef pieces, crispy strips, fries, toum, coleslaw & pickles.',
    price: 450,
    cost: 270,
    category: 'offers',
    unit: 'صينية',
    unitEn: 'Tray',
    popular: true,
    sort: 16,
  },
  {
    id: 'of-kings-tray',
    name: 'صينية ملوك الشام العائلية',
    nameEn: 'Kings of Sham Family Tray',
    desc: 'تكفي ٦–٨ أفراد: ٢٤ قطعة شاورما دجاج ولحم، ماريا، كريسبي، شيش طاووق، أرز وبطاطس وثوميات.',
    descEn: 'Serves 6–8: 24 shawarma pieces, Maria, crispy, shish tawook, rice, fries & toum cups.',
    price: 690,
    cost: 410,
    category: 'offers',
    unit: 'صينية',
    unitEn: 'Tray',
    sort: 17,
  },

  // المقبلات والجانبيات (3)
  {
    id: 'sd-fries',
    name: 'بطاطس سوبر سوري',
    nameEn: 'Super Syrian Fries',
    desc: 'بطاطس مقرمشة متبلة ببهارات الشام الخاصة تقدم مع علبة ثومية.',
    descEn: 'Crispy fries seasoned with Syrian spice blend, served with garlic toum.',
    price: 45,
    cost: 18,
    category: 'sides',
    unit: 'علبة',
    unitEn: 'Box',
    sort: 18,
  },
  {
    id: 'sd-toum',
    name: 'ثومية إضافية',
    nameEn: 'Extra Garlic Toum',
    desc: 'ثومية دمشقية كريمية أصلية محضرة يومياً.',
    descEn: 'Creamy authentic Damascene garlic sauce freshly prepared daily.',
    price: 20,
    cost: 7,
    category: 'sides',
    unit: 'علبة',
    unitEn: 'Cup',
    sort: 19,
  },
  {
    id: 'sd-pickles',
    name: 'مخلل شامي مشكل',
    nameEn: 'Mixed Syrian Pickles',
    desc: 'خيار ولفت مخلل مقرمش على الطريقة السورية.',
    descEn: 'Crunchy pickled cucumbers and turnips prepared the Syrian way.',
    price: 25,
    cost: 8,
    category: 'sides',
    unit: 'علبة',
    unitEn: 'Cup',
    sort: 20,
  },
];

export const INITIAL_BRANCHES: Branch[] = [
  {
    id: 'downtown',
    name: 'فرع وسط البلد',
    nameEn: 'Downtown Branch',
    area: 'وسط البلد — القاهرة',
    areaEn: 'Downtown — Cairo',
    address: 'شارع طلعت حرب، وسط البلد، القاهرة',
    addressEn: 'Talaat Harb St, Downtown, Cairo',
    hours: 'يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً',
    hoursEn: 'Daily 11:00 AM — 3:00 AM',
    branch_lat: 30.0478,
    branch_lng: 31.2385,
    branch_maps_link: 'https://www.google.com/maps?q=30.0478,31.2385',
  },
  {
    id: 'heliopolis',
    name: 'فرع مصر الجديدة',
    nameEn: 'Heliopolis Branch',
    area: 'مصر الجديدة — القاهرة',
    areaEn: 'Heliopolis — Cairo',
    address: 'ميدان روكسي، شارع الحجاز، مصر الجديدة، القاهرة',
    addressEn: 'Roxy Square, El Hegaz St, Heliopolis, Cairo',
    hours: 'يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً',
    hoursEn: 'Daily 11:00 AM — 3:00 AM',
    branch_lat: 30.0915,
    branch_lng: 31.3168,
    branch_maps_link: 'https://www.google.com/maps?q=30.0915,31.3168',
  },
  {
    id: 'nasr-city',
    name: 'فرع مدينة نصر — عباس العقاد',
    nameEn: 'Nasr City — Abbas El Akkad',
    area: 'مدينة نصر — القاهرة',
    areaEn: 'Nasr City — Cairo',
    address: 'شارع عباس العقاد الرئيسي، مدينة نصر، القاهرة',
    addressEn: 'Main Abbas El Akkad St, Nasr City, Cairo',
    hours: 'يومياً ١١:٠٠ صباحاً — ٤:٠٠ فجراً',
    hoursEn: 'Daily 11:00 AM — 4:00 AM',
    branch_lat: 30.0566,
    branch_lng: 31.3365,
    branch_maps_link: 'https://www.google.com/maps?q=30.0566,31.3365',
  },
  {
    id: 'imbaba',
    name: 'فرع إمبابة',
    nameEn: 'Imbaba Branch',
    area: 'إمبابة — الجيزة',
    areaEn: 'Imbaba — Giza',
    address: 'شارع الوحدة الرئيسي، إمبابة، الجيزة',
    addressEn: 'Main El Wehda St, Imbaba, Giza',
    hours: 'يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً',
    hoursEn: 'Daily 11:00 AM — 3:00 AM',
  },
];

// Kept for backward compatibility if any module reads initial branches directly
export const BRANCHES: Branch[] = INITIAL_BRANCHES;

export const INITIAL_REVIEWS: CustomerReview[] = [
  {
    id: 'rev-1',
    authorName: 'أحمد محمود',
    rating: 5,
    comment: 'أحسن شاورما سوري وماريا دجاج في وسط البلد بلا منازع، التتبيلة مظبوطة والثومية أصلية والتوصيل وصل سخن جداً.',
    source: 'google_maps',
    createdAt: '2026-11-28T19:30:00.000Z',
  },
  {
    id: 'rev-2',
    authorName: 'سارة عبد الرحمن',
    rating: 5,
    comment: 'طلبنا صينية اللمة السورية في العزومة وكانت مشرفة جداً، الكمية وفيرة والمخلل والعيش الصاج ممتازين.',
    source: 'google_maps',
    createdAt: '2026-12-01T21:15:00.000Z',
  },
  {
    id: 'rev-3',
    authorName: 'كريم طارق',
    rating: 5,
    comment: 'وجبة العربي دبل مع الكريسبي طعمهم خيالي ونظافة وتغليف محترمين جداً. فرع عباس العقاد سريع في التجهيز.',
    source: 'google_maps',
    createdAt: '2026-12-04T18:45:00.000Z',
  },
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'قيد المراجعة',
  preparing: 'جاري التحضير',
  delivering: 'مع المندوب',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

export const ORDER_STATUS_LABELS_EN: Record<OrderStatus, string> = {
  new: 'Received',
  preparing: 'Preparing',
  delivering: 'With Courier',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'كاش عند الاستلام',
  vodafone_cash: 'فودافون كاش',
  instapay: 'إنستا باي',
  online_card: 'بطاقة بنكية أونلاين',
};

export const PAYMENT_METHOD_LABELS_EN: Record<PaymentMethod, string> = {
  cash: 'Cash on Delivery',
  vodafone_cash: 'Vodafone Cash',
  instapay: 'InstaPay',
  online_card: 'Online Card',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  awaiting_payment: 'في انتظار الدفع',
  awaiting_verification: 'في انتظار المراجعة',
  verified: 'تم التحقق',
  rejected: 'مرفوض',
};

export const PAYMENT_STATUS_LABELS_EN: Record<PaymentStatus, string> = {
  awaiting_payment: 'Awaiting Payment',
  awaiting_verification: 'Awaiting Verification',
  verified: 'Verified',
  rejected: 'Rejected',
};

export function formatEgp(value: number, lang: 'ar' | 'en' = 'ar'): string {
  const num = Math.round(value).toLocaleString('en-US');
  return lang === 'en' ? `${num} EGP` : `${num} ج.م`;
}

export function normalizePhoneKey(raw: string): string {
  const digits = (raw || '').replace(/[^\d]/g, '');
  if (digits.startsWith('20') && digits.length === 12) {
    return digits.slice(1);
  }
  return digits;
}

export function getWhatsAppUrl(text: string, whatsappDigits?: string): string {
  const cleanDigits = (whatsappDigits || BRAND.whatsappDigits).replace(/[^\d]/g, '') || BRAND.whatsappDigits;
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(text)}`;
}
