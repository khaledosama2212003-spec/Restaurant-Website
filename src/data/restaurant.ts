import { Branch, CategoryId, CustomerReview, MenuItem, OrderStatus, PaymentMethod, PaymentStatus } from '../types';

export const BRAND = {
  name: 'مطعم جيت بوئتك',
  shortName: 'جيت بوئتك',
  englishName: 'Get Boatk',
  tagline: 'الطعم الدمشقي الفاخر... من قلب الشام لبابك',
  since: '1982',
  hotline: '17514',
  whatsappDisplay: '+20 122 922 2208',
  whatsappDigits: '201229222208',
  googleMapsListingUrl: 'https://maps.app.goo.gl/ZDegsnCyxM7vamMAA',
  googleMapsPlaceName: 'مطعم جيت بوئتك وسط البلد',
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

// Loyalty rules: Earn 1 point for every 10 EGP spent on delivered orders; 1 point = 1 EGP discount.
export const LOYALTY_CONFIG = {
  egpPerPointEarned: 10,
  egpPerPointRedeemed: 1,
};

export const CATEGORIES: { id: CategoryId; name: string; subtitle: string }[] = [
  { id: 'shawarma', name: 'الشاورما السوري', subtitle: 'سيخ دمشقي على الفحم وخبز الصاج' },
  { id: 'western', name: 'الغربي', subtitle: 'كريسبي، إسكالوب، وشيش طاووق' },
  { id: 'maria', name: 'الماريا', subtitle: 'صاج محمص محشو بالجبنة الموتزاريلا' },
  { id: 'offers', name: 'صواني وعروض اللمة', subtitle: 'صواني عائلية متكاملة للمات الكبيرة' },
  { id: 'sides', name: 'المقبلات والجانبيات', subtitle: 'بطاطس سوري وثومية دمشقية أصلية' },
];

export const MENU_ITEMS: MenuItem[] = [
  // الشاورما السوري (6)
  {
    id: 'sh-chicken-sandwich',
    name: 'شاورما دجاج سوري (ساندوتش فرط)',
    desc: 'شاورما دجاج متبلة على الطريقة الدمشقية، خبز صاج محمص، ثومية أصلية ومخلل خيار.',
    price: 75,
    cost: 42,
    category: 'shawarma',
    unit: 'ساندوتش',
    popular: true,
    sort: 1,
  },
  {
    id: 'sh-beef-sandwich',
    name: 'شاورما لحم دمشقي (ساندوتش)',
    desc: 'شرائح لحم بقري متبل بالبهارات الشامية مع طحينة، بقدونس، بصل بالسماق ومخلل.',
    price: 95,
    cost: 56,
    category: 'shawarma',
    unit: 'ساندوتش',
    popular: true,
    sort: 2,
  },
  {
    id: 'sh-arabi-chicken-single',
    name: 'وجبة عربي دجاج سنجل',
    desc: '٦ قطع شاورما دجاج صاج مقطعة ومحمصة، بطاطس مقرمشة، ثومية، كول سلو ومخلل.',
    price: 130,
    cost: 74,
    category: 'shawarma',
    unit: 'وجبة',
    popular: true,
    sort: 3,
  },
  {
    id: 'sh-arabi-chicken-double',
    name: 'وجبة عربي دجاج دبل',
    desc: '١٢ قطعة شاورما دجاج صاج مع بطاطس حجم عائلي، ٢ ثومية، كول سلو ومخلل شامي.',
    price: 175,
    cost: 102,
    category: 'shawarma',
    unit: 'وجبة',
    sort: 4,
  },
  {
    id: 'sh-arabi-beef-single',
    name: 'وجبة عربي لحم سنجل',
    desc: '٦ قطع شاورما لحم دمشقية، بطاطس، طحينة، بصل بالسماق ومخلل لفت وخيار.',
    price: 165,
    cost: 98,
    category: 'shawarma',
    unit: 'وجبة',
    sort: 5,
  },
  {
    id: 'sh-arabi-beef-double',
    name: 'وجبة عربي لحم دبل',
    desc: '١٢ قطعة شاورما لحم فاخرة، بطاطس سوبر، ٢ طحينة، سلطة ومخللات شامية.',
    price: 215,
    cost: 130,
    category: 'shawarma',
    unit: 'وجبة',
    sort: 6,
  },

  // الغربي (7)
  {
    id: 'ws-crispy-sandwich',
    name: 'ساندوتش كريسبي دجاج',
    desc: 'صدور دجاج مقرمشة بتتبيلة خاصة، خس، شيدر، صوص كوكتيل وخبز صاج أو كيزر.',
    price: 85,
    cost: 48,
    category: 'western',
    unit: 'ساندوتش',
    popular: true,
    sort: 7,
  },
  {
    id: 'ws-crispy-meal',
    name: 'وجبة كريسبي دجاج',
    desc: '٤ قطع كريسبي مقرمشة، أرز بسمتي أو بطاطس، كول سلو، ثومية وخبز محمص.',
    price: 140,
    cost: 80,
    category: 'western',
    unit: 'وجبة',
    sort: 8,
  },
  {
    id: 'ws-escalope-sandwich',
    name: 'ساندوتش إسكالوب بانيه',
    desc: 'فيليه دجاج بانيه ذهبي مع خس، طماطم، مخلل وصوص مايونيز بالثوم.',
    price: 90,
    cost: 52,
    category: 'western',
    unit: 'ساندوتش',
    sort: 9,
  },
  {
    id: 'ws-escalope-meal',
    name: 'وجبة إسكالوب بانيه',
    desc: 'قطعتان إسكالوب دجاج ذهبي مقرمش، بطاطس مقلية، كول سلو، ثومية وخبز.',
    price: 150,
    cost: 86,
    category: 'western',
    unit: 'وجبة',
    sort: 10,
  },
  {
    id: 'ws-shish-sandwich',
    name: 'ساندوتش شيش طاووق',
    desc: 'مكعبات صدور دجاج مشوية على الجريل بتتبيلة الليمون والزعتر مع ثومية ومخلل.',
    price: 95,
    cost: 54,
    category: 'western',
    unit: 'ساندوتش',
    sort: 11,
  },
  {
    id: 'ws-shish-meal',
    name: 'وجبة شيش طاووق',
    desc: 'أسياخ شيش طاووق مشوية مع أرز مبهر أو بطاطس، ثومية، كول سلو وخضار مشوي.',
    price: 155,
    cost: 88,
    category: 'western',
    unit: 'وجبة',
    sort: 12,
  },
  {
    id: 'ws-mexico-spicy',
    name: 'ميكسيكو دجاج سبايسي',
    desc: 'شرائح دجاج مشوية مع فلفل ألوان، ذرة حلوة، هلابينو، جبنة شيدر وصوص سبايسي.',
    price: 145,
    cost: 82,
    category: 'western',
    unit: 'وجبة',
    popular: true,
    sort: 13,
  },

  // الماريا (2)
  {
    id: 'mr-chicken',
    name: 'ماريا شاورما دجاج',
    desc: 'طبقتان من خبز الصاج المحمص بالزبدة، شاورما دجاج، جبنة موتزاريلا سايحة ومخلل.',
    price: 120,
    cost: 68,
    category: 'maria',
    unit: 'طلب',
    popular: true,
    sort: 14,
  },
  {
    id: 'mr-beef',
    name: 'ماريا شاورما لحم',
    desc: 'صاج مقرمش محشو بشاورما اللحم الدمشقي وجبنة الموتزاريلا السايحة والطحينة.',
    price: 145,
    cost: 86,
    category: 'maria',
    unit: 'طلب',
    sort: 15,
  },

  // صواني وعروض اللمة (2)
  {
    id: 'of-lamma-tray',
    name: 'صينية اللمة السورية',
    desc: 'تكفي ٤–٥ أفراد: ١٨ قطعة عربي دجاج ولحم، قطع كريسبي، بطاطس، ثومية، كول سلو ومخلل.',
    price: 450,
    cost: 270,
    category: 'offers',
    unit: 'صينية',
    popular: true,
    sort: 16,
  },
  {
    id: 'of-kings-tray',
    name: 'صينية ملوك الشام العائلية',
    desc: 'تكفي ٦–٨ أفراد: ٢٤ قطعة شاورما دجاج ولحم، ماريا، كريسبي، شيش طاووق، أرز وبطاطس وثوميات.',
    price: 690,
    cost: 410,
    category: 'offers',
    unit: 'صينية',
    sort: 17,
  },

  // المقبلات والجانبيات (3)
  {
    id: 'sd-fries',
    name: 'بطاطس سوبر سوري',
    desc: 'بطاطس مقرمشة متبلة ببهارات الشام الخاصة تقدم مع علبة ثومية.',
    price: 45,
    cost: 18,
    category: 'sides',
    unit: 'علبة',
    sort: 18,
  },
  {
    id: 'sd-toum',
    name: 'ثومية إضافية',
    desc: 'ثومية دمشقية كريمية أصلية محضرة يومياً.',
    price: 20,
    cost: 7,
    category: 'sides',
    unit: 'علبة',
    sort: 19,
  },
  {
    id: 'sd-pickles',
    name: 'مخلل شامي مشكل',
    desc: 'خيار ولفت مخلل مقرمش على الطريقة السورية.',
    price: 25,
    cost: 8,
    category: 'sides',
    unit: 'علبة',
    sort: 20,
  },
];

export const BRANCHES: Branch[] = [
  {
    id: 'downtown',
    name: 'فرع وسط البلد',
    area: 'وسط البلد — القاهرة',
    address: 'شارع طلعت حرب، وسط البلد، القاهرة',
    hours: 'يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً',
    lat: 30.0478,
    lng: 31.2385,
    mapsQuery: 'https://maps.app.goo.gl/ZDegsnCyxM7vamMAA',
  },
  {
    id: 'heliopolis',
    name: 'فرع مصر الجديدة',
    area: 'مصر الجديدة — القاهرة',
    address: 'ميدان روكسي، شارع الحجاز، مصر الجديدة، القاهرة',
    hours: 'يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً',
    lat: 30.0915,
    lng: 31.3168,
    mapsQuery: 'https://www.google.com/maps/search/?api=1&query=مصر+الجديدة+روكسي+القاهرة',
  },
  {
    id: 'nasr-city',
    name: 'فرع مدينة نصر — عباس العقاد',
    area: 'مدينة نصر — القاهرة',
    address: 'شارع عباس العقاد الرئيسي، مدينة نصر، القاهرة',
    hours: 'يومياً ١١:٠٠ صباحاً — ٤:٠٠ فجراً',
    lat: 30.0566,
    lng: 31.3365,
    mapsQuery: 'https://www.google.com/maps/search/?api=1&query=شارع+عباس+العقاد+مدينة+نصر+القاهرة',
  },
  {
    id: 'imbaba',
    name: 'فرع إمبابة',
    area: 'إمبابة — الجيزة',
    address: 'شارع الوحدة الرئيسي، إمبابة، الجيزة',
    hours: 'يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً',
    lat: 30.0772,
    lng: 31.2072,
    mapsQuery: 'https://www.google.com/maps/search/?api=1&query=شارع+الوحدة+إمبابة+الجيزة',
  },
];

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

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'كاش عند الاستلام',
  vodafone_cash: 'فودافون كاش',
  instapay: 'إنستا باي',
  online_card: 'بطاقة بنكية أونلاين',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  awaiting_payment: 'في انتظار الدفع',
  awaiting_verification: 'في انتظار المراجعة',
  verified: 'تم التحقق',
  rejected: 'مرفوض',
};

export function formatEgp(value: number): string {
  return `${Math.round(value).toLocaleString('en-US')} ج.م`;
}

export function getWhatsAppUrl(text: string): string {
  return `https://wa.me/${BRAND.whatsappDigits}?text=${encodeURIComponent(text)}`;
}
