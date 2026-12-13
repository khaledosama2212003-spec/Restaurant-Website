import {
  Branch,
  Coupon,
  CustomerReview,
  DeliveryZone,
  LoyaltySettings,
  MenuCategory,
  MenuItem,
  NotificationTemplate,
  OrderStatus,
  PaymentGatewaysConfig,
  PaymentMethod,
  PaymentStatus,
  RestaurantSettings,
  RestaurantTable,
  RolePermissionsMatrix,
  UserPermissions,
  UserRole,
} from '../types';
import { DEFAULT_THEME } from '../utils/theme';

export const BRAND = {
  name: 'مطعم النمر',
  shortName: 'مطعم النمر',
  englishName: 'Al-Nimr Restaurant',
  tagline: 'الطعم الدمشقي الفاخر... من قلب الشام لبابك',
  taglineEn: 'Authentic Damascene Taste... From Damascus to Your Door',
  since: '1986',
  hotline: '12554',
  whatsappDisplay: '+201012345678',
  whatsappDigits: '+201012345678',
  googleMapsListingUrl: 'https://maps.app.goo.gl/ZDegsnCyxM7vamMAA',
  googleMapsPlaceName: 'مطعم النمر وسط البلد',
  googleMapsPlaceNameEn: 'Al-Nimr Restaurant — Downtown',
  googleRating: 5.0,
  vodafoneCashNumber: '01034285561',
  instaPayNumber: '01553813697',
  adminOwnerEmail: 'admin@alnimr.com',
};

export const BRAND_LOGO = '/pwa-512x512.png';
export const HERO_IMAGE = '/src/assets/images/hero_shawarma_feast_1796747216581.jpg';

export const CATEGORY_IMAGES: Record<string, string> = {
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

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionsMatrix = {
  delivery: {
    menu: false,
    orders: true,
    reservations: false,
    customers: false,
    reports: false,
    settings: false,
    reviews: false,
    paymentGateways: false,
    deliveryZones: false,
  },
  cashier: {
    menu: false,
    orders: true,
    reservations: true,
    customers: true,
    reports: false,
    settings: false,
    reviews: true,
    paymentGateways: false,
    deliveryZones: false,
  },
  admin: {
    menu: true,
    orders: true,
    reservations: true,
    customers: true,
    reports: true,
    settings: true,
    reviews: true,
    paymentGateways: true,
    deliveryZones: true,
  },
};

export const DEFAULT_PAYMENT_GATEWAYS: PaymentGatewaysConfig = {
  cash: true,
  vodafone_cash: true,
  instapay: true,
  online_card: true,
  kashier: { enabled: false, merchantId: '', testMode: true },
  paymob: { enabled: false, iframeId: '', integrationId: '', testMode: true },
  fawry: { enabled: false, merchantCode: '', testMode: true },
};

export const DEFAULT_NOTIFICATION_TEMPLATES: NotificationTemplate[] = [
  {
    id: 'tpl-confirmed',
    titleAr: 'تم تأكيد طلبك',
    titleEn: 'Order Confirmed',
    messageAr: 'تم استلام وتأكيد طلبك رقم {code} وجاري تحويله للمطبخ.',
    messageEn: 'Your order #{code} has been confirmed and sent to kitchen.',
    triggerType: 'confirmed',
    active: true,
  },
  {
    id: 'tpl-preparing',
    titleAr: 'جاري تجهيز طلبك',
    titleEn: 'Preparing Your Order',
    messageAr: 'الشيف بدأ في تحضير طلبك رقم {code} الآن.',
    messageEn: 'Our chef is preparing your order #{code} right now.',
    triggerType: 'preparing',
    active: true,
  },
  {
    id: 'tpl-delivering',
    titleAr: 'طلبك في الطريق إليك',
    titleEn: 'Order On The Way',
    messageAr: 'المندوب خرج بالطلب رقم {code} وفي طريقه إليك الآن.',
    messageEn: 'Our courier is on the way with your order #{code}.',
    triggerType: 'delivering',
    active: true,
  },
  {
    id: 'tpl-nearby',
    titleAr: 'المندوب قريب منك',
    titleEn: 'Courier Nearby',
    messageAr: 'المندوب على وشك الوصول لعنوانك لتسليم الطلب رقم {code}.',
    messageEn: 'Our courier is almost at your location for order #{code}.',
    triggerType: 'nearby',
    active: true,
  },
  {
    id: 'tpl-delivered',
    titleAr: 'تم تسليم طلبك بالهنا والشفا',
    titleEn: 'Order Delivered',
    messageAr: 'تم تسليم طلبك رقم {code} بنجاح. يسعدنا تقييمك!',
    messageEn: 'Order #{code} has been delivered. Enjoy your meal!',
    triggerType: 'delivered',
    active: true,
  },
  {
    id: 'tpl-rating',
    titleAr: 'رأيك يهمنا',
    titleEn: 'We Value Your Feedback',
    messageAr: 'نأمل أن يكون طلبك قد نال إعجابك! قيّم تجربتك معنا على خرائط جوجل.',
    messageEn: 'Hope you enjoyed your meal! Rate us on Google Maps.',
    triggerType: 'rating_prompt',
    active: true,
  },
];

export const DEFAULT_RESTAURANT_SETTINGS: RestaurantSettings = {
  hotline: BRAND.hotline,
  showHotline: true,
  extraHotlines: [],
  whatsappNumber: BRAND.whatsappDigits,
  vodafoneCashNumber: BRAND.vodafoneCashNumber,
  instaPayNumber: BRAND.instaPayNumber,
  paymentMethods: {
    cash: true,
    vodafone_cash: true,
    instapay: true,
    online_card: true,
  },
  homeBranchesCount: 4,
  heroTitleAr: BRAND.name,
  heroTitleEn: BRAND.englishName,
  heroSubtitleAr: `${BRAND.tagline}. شاورما دمشقية على السيخ، خبز صاج محمص، وثومية أصلية تصلك ساخنة أينما كنت.`,
  heroSubtitleEn: `${BRAND.taglineEn}. Charcoal-spit Damascene shawarma, toasted saj bread, and authentic toum delivered piping hot.`,
  splashSubtitleAr: 'الطعم الدمشقي الفاخر',
  splashSubtitleEn: 'Authentic Damascene Taste',
  foundingText: 'منذ 1986',
  showFoundingText: true,
  welcomeMessageAr: 'أهلا بيك في مطعم النمر',
  brandingVersion: 1,
  orderNumberPrefix: 'NIMR',
  orderSequence: 1000,
  availableTablesToShow: 10,
  depositCustomMessage: 'برجاء تحويل العربون لتأكيد الحجز',
  autoTranslateEnabled: true,
  showBestSellersFirst: true,
  heroSlides: [
    {
      id: 'slide-1',
      imageUrl: '/src/assets/images/hero_shawarma_feast_1796747216581.jpg',
      caption: 'شاورما دمشقية أصلية على السيخ',
    },
    {
      id: 'slide-2',
      imageUrl: '/src/assets/images/cat_shawarma_arabi_1796747215723.jpg',
      caption: 'وجبات عربي وفتة شاورما سورية',
    },
    {
      id: 'slide-3',
      imageUrl: '/src/assets/images/cat_family_tray_1796747217054.jpg',
      caption: 'صواني اللمة السورية للمات الكبيرة',
    },
  ],
  socialLinks: {
    facebook: 'https://facebook.com',
    instagram: 'https://instagram.com',
    tiktok: 'https://tiktok.com',
    youtube: '',
    youtubeEnabled: false,
    telegram: '',
    telegramEnabled: false,
  },
  workingHours: {
    openTime: '12:00',
    closeTime: '03:00',
    daysOff: [],
    allowPreOrders: true,
  },
  requireTableDeposit: false,
  tableDepositAmount: 100,
  rolePermissions: DEFAULT_ROLE_PERMISSIONS,
  paymentGateways: DEFAULT_PAYMENT_GATEWAYS,
  notificationTemplates: DEFAULT_NOTIFICATION_TEMPLATES,
  globalTheme: DEFAULT_THEME,
};

export const DEFAULT_PERMISSIONS_BY_ROLE: Record<UserRole, UserPermissions> = {
  customer: {
    viewOrders: false,
    editMenu: false,
    manageBranches: false,
    manageLoyalty: false,
    sendNotifications: false,
    viewReports: false,
  },
  delivery: {
    viewOrders: true,
    editMenu: false,
    manageBranches: false,
    manageLoyalty: false,
    sendNotifications: false,
    viewReports: false,
  },
  cashier: {
    viewOrders: true,
    editMenu: false,
    manageBranches: false,
    manageLoyalty: false,
    sendNotifications: false,
    viewReports: false,
  },
  admin: {
    viewOrders: true,
    editMenu: true,
    manageBranches: true,
    manageLoyalty: true,
    sendNotifications: true,
    viewReports: true,
  },
};

export const INITIAL_CATEGORIES: MenuCategory[] = [
  {
    id: 'shawarma',
    name: 'الشاورما السوري',
    nameEn: 'Syrian Shawarma',
    subtitle: 'سيخ دمشقي على الفحم وخبز الصاج',
    subtitleEn: 'Damascene charcoal spit & toasted saj bread',
    image: CATEGORY_IMAGES.shawarma,
    sort: 1,
  },
  {
    id: 'western',
    name: 'الغربي',
    nameEn: 'Western Grills & Crispy',
    subtitle: 'كريسبي، إسكالوب، وشيش طاووق',
    subtitleEn: 'Crispy chicken, escalope, and shish tawook',
    image: CATEGORY_IMAGES.western,
    sort: 2,
  },
  {
    id: 'maria',
    name: 'الماريا',
    nameEn: 'Maria Saj',
    subtitle: 'صاج محمص محشو بالجبنة الموتزاريلا',
    subtitleEn: 'Toasted saj stuffed with melted mozzarella',
    image: CATEGORY_IMAGES.maria,
    sort: 3,
  },
  {
    id: 'offers',
    name: 'صواني وعروض اللمة',
    nameEn: 'Family Trays & Offers',
    subtitle: 'صواني عائلية متكاملة للمات الكبيرة',
    subtitleEn: 'Complete family feasts for big gatherings',
    image: CATEGORY_IMAGES.offers,
    sort: 4,
  },
  {
    id: 'sides',
    name: 'المقبلات والجانبيات',
    nameEn: 'Sides & Extras',
    subtitle: 'بطاطس سوري وثومية دمشقية أصلية',
    subtitleEn: 'Syrian fries & authentic Damascene garlic toum',
    image: CATEGORY_IMAGES.sides,
    sort: 5,
  },
];

export const CATEGORIES = INITIAL_CATEGORIES;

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
    isAvailable: true,
    stockQuantity: -1,
    popular: true,
    pinnedBestSeller: true,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
    popular: true,
    pinnedBestSeller: true,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
    popular: true,
    pinnedBestSeller: true,
    bogoOffer: true,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    isAvailable: true,
    stockQuantity: -1,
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
    phone: '01012345678',
    landline: '0223912345',
    hours: 'يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً',
    hoursEn: 'Daily 11:00 AM — 3:00 AM',
    branch_lat: 30.0478,
    branch_lng: 31.2385,
    branch_maps_link: 'https://maps.app.goo.gl/ZDegsnCyxM7vamMAA',
  },
  {
    id: 'heliopolis',
    name: 'فرع مصر الجديدة',
    nameEn: 'Heliopolis Branch',
    area: 'مصر الجديدة — القاهرة',
    areaEn: 'Heliopolis — Cairo',
    address: 'ميدان روكسي، شارع الحجاز، مصر الجديدة، القاهرة',
    addressEn: 'Roxy Square, El Hegaz St, Heliopolis, Cairo',
    phone: '01098765432',
    landline: '0224156789',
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
    phone: '01123456789',
    landline: '0222712345',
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
    phone: '01234567890',
    landline: '0233112345',
    hours: 'يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً',
    hoursEn: 'Daily 11:00 AM — 3:00 AM',
    branch_lat: 30.0750,
    branch_lng: 31.2150,
    branch_maps_link: 'https://www.google.com/maps?q=30.0750,31.2150',
  },
];

export const INITIAL_DELIVERY_ZONES: DeliveryZone[] = [
  {
    id: 'zone-tanta-stadium',
    name: 'طنطا — الاستاد والجامعة',
    nameEn: 'Tanta — Stadium & University',
    branchId: 'all',
    deliveryFee: 30,
    minOrder: 0,
    deliveryTime: '30-45 دقيقة',
    deliveryTimeEn: '30-45 min',
    isActive: true,
  },
  {
    id: 'zone-downtown',
    name: 'وسط البلد والزمالك وجاردن سيتي',
    nameEn: 'Downtown, Zamalek & Garden City',
    branchId: 'downtown',
    deliveryFee: 25,
    minOrder: 0,
    deliveryTime: '25-40 دقيقة',
    deliveryTimeEn: '25-40 min',
    isActive: true,
  },
  {
    id: 'zone-nasr-heliopolis',
    name: 'مدينة نصر ومصر الجديدة',
    nameEn: 'Nasr City & Heliopolis',
    branchId: 'all',
    deliveryFee: 30,
    minOrder: 0,
    deliveryTime: '35-50 دقيقة',
    deliveryTimeEn: '35-50 min',
    isActive: true,
  },
  {
    id: 'zone-imbaba-mohandessin',
    name: 'إمبابة والمهندسين والدقي',
    nameEn: 'Imbaba, Mohandessin & Dokki',
    branchId: 'all',
    deliveryFee: 25,
    minOrder: 0,
    deliveryTime: '30-45 دقيقة',
    deliveryTimeEn: '30-45 min',
    isActive: true,
  },
];

export const INITIAL_COUPONS: Coupon[] = [
  {
    id: 'cpn-ahmed10',
    code: 'AHMED10',
    discountType: 'percent',
    discountValue: 10,
    applyTo: 'whole_order',
    minOrder: 100,
    expiryDate: '2027-12-31',
    usageLimit: 500,
    usedCount: 0,
    isActive: true,
  },
  {
    id: 'cpn-sham25',
    code: 'SHAM25',
    discountType: 'fixed',
    discountValue: 25,
    applyTo: 'whole_order',
    minOrder: 200,
    expiryDate: '2027-12-31',
    usageLimit: 200,
    usedCount: 0,
    isActive: true,
  },
];

export function generateTablesForBranch(branchId: string, count: number): RestaurantTable[] {
  const safeCount = Math.max(0, Math.min(100, Math.round(count)));
  const tables: RestaurantTable[] = [];
  for (let i = 1; i <= safeCount; i++) {
    const seats: 2 | 4 | 6 = i % 5 === 0 ? 6 : i % 3 === 0 ? 2 : 4;
    tables.push({
      id: `tbl_${branchId}_${i}`,
      branchId,
      tableNumber: i,
      seats,
      status: 'available',
    });
  }
  return tables;
}

export const INITIAL_TABLES: RestaurantTable[] = [
  ...generateTablesForBranch('downtown', 15),
  ...generateTablesForBranch('heliopolis', 12),
  ...generateTablesForBranch('nasr-city', 10),
  ...generateTablesForBranch('imbaba', 8),
];

export const BRANCHES: Branch[] = INITIAL_BRANCHES;

export const INITIAL_REVIEWS: CustomerReview[] = [
  {
    id: 'rev-1',
    authorName: 'أحمد محمود',
    branchId: 'downtown',
    branchName: 'فرع وسط البلد',
    rating: 5,
    comment: 'أحسن شاورما سوري وماريا دجاج في وسط البلد بلا منازع، التتبيلة مظبوطة والثومية أصلية والتوصيل وصل سخن جداً.',
    source: 'google_maps',
    createdAt: '2026-11-28T19:30:00.000Z',
  },
  {
    id: 'rev-2',
    authorName: 'سارة عبد الرحمن',
    branchId: 'heliopolis',
    branchName: 'فرع مصر الجديدة',
    rating: 5,
    comment: 'طلبنا صينية اللمة السورية في العزومة وكانت مشرفة جداً، الكمية وفيرة والمخلل والعيش الصاج ممتازين.',
    source: 'google_maps',
    createdAt: '2026-12-01T21:15:00.000Z',
  },
  {
    id: 'rev-3',
    authorName: 'كريم طارق',
    branchId: 'nasr-city',
    branchName: 'فرع مدينة نصر — عباس العقاد',
    rating: 5,
    comment: 'وجبة العربي دبل مع الكريسبي طعمهم خيالي ونظافة وتغليف محترمين جداً. فرع عباس العقاد سريع في التجهيز.',
    source: 'google_maps',
    createdAt: '2026-12-04T18:45:00.000Z',
  },
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'تم الاستلام',
  preparing: 'قيد التجهيز',
  delivering: 'مع الدليفري',
  delivered: 'تم التوصيل',
  cancelled: 'ملغي',
};

export const ORDER_STATUS_LABELS_EN: Record<OrderStatus, string> = {
  new: 'Received',
  preparing: 'Preparing',
  delivering: 'With Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'كاش عند الاستلام',
  vodafone_cash: 'فودافون كاش',
  instapay: 'إنستا باي',
  online_card: 'فيزا / بطاقة أونلاين',
};

export const PAYMENT_METHOD_LABELS_EN: Record<PaymentMethod, string> = {
  cash: 'Cash on Delivery',
  vodafone_cash: 'Vodafone Cash',
  instapay: 'InstaPay',
  online_card: 'Visa / Online Card',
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

export function getWhatsAppUrl(text: string, whatsappRaw?: string): string {
  const cleanDigits =
    (whatsappRaw || BRAND.whatsappDigits).replace(/[\s+()-]/g, '').replace(/[^\d]/g, '') ||
    BRAND.whatsappDigits.replace(/[^\d]/g, '');
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(text)}`;
}

export function getCustomerWhatsAppUrl(customerPhone: string, text: string): string {
  const digits = normalizePhoneKey(customerPhone);
  const intl = digits.startsWith('01') ? `2${digits}` : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

export function maskPhoneForRole(phone: string, role?: UserRole): string {
  if (!phone) return '—';
  if (role === 'delivery') {
    const clean = phone.trim();
    if (clean.length <= 4) return clean;
    return `*******${clean.slice(-4)}`;
  }
  return phone;
}
