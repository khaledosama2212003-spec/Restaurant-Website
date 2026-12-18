import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Edit3,
  Gift,
  ImagePlus,
  Languages,
  Layers,
  Loader2,
  Phone,
  Pin,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { BRAND_LOGO, formatEgp } from '../../data/restaurant';
import { useLanguage } from '../../i18n/LanguageContext';
import { useStore } from '../../store/useStore';
import { CategoryId, HeroSlide, MenuCategory, MenuItem } from '../../types';
import {
  apiFetch,
  deleteImageFromR2,
  isManagedR2Url,
  MAX_LOGO_BYTES,
  MAX_MENU_IMAGE_BYTES,
  uploadImageToR2,
  validateImageFile,
} from '../../utils/apiAuth';
import { autoTranslateText } from '../../utils/autoTranslate';
import { compressUploadedImage } from '../../utils/imageCompression';
import { deleteProductFromDb, saveProductToDb } from '../../utils/d1Api';

/* ==================== 1. MENU & CATEGORIES PANEL ==================== */
export function AdminMenuManagerPanel() {
  const {
    categories,
    menuItems,
    restaurantSettings,
    addCategory,
    updateCategory,
    deleteCategory,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    toggleItemAvailability,
    toggleItemPinnedBestSeller,
    toggleItemBogoOffer,
    updateRestaurantSettings,
    saveConfigToServer,
  } = useStore();
  const { lang, t } = useLanguage();
  const [translatingField, setTranslatingField] = useState<string | null>(null);
  const [menuPrefMsg, setMenuPrefMsg] = useState('');

  // Category Form state
  const [editingCat, setEditingCat] = useState<MenuCategory | null>(null);
  const [catName, setCatName] = useState('');
  const [catNameEn, setCatNameEn] = useState('');
  const [catSub, setCatSub] = useState('');
  const [catSort, setCatSort] = useState('1');
  const [catImage, setCatImage] = useState('');
  const [catImgInfo, setCatImgInfo] = useState('');
  const [catImgErr, setCatImgErr] = useState('');
  const [catImgUploading, setCatImgUploading] = useState(false);
  const [confirmDeleteCatImg, setConfirmDeleteCatImg] = useState(false);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);
  const [confirmDeleteCatImgId, setConfirmDeleteCatImgId] = useState<string | null>(null);
  const [catMsg, setCatMsg] = useState('');

  // Menu Item Form state
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemNameEn, setItemNameEn] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemDescEn, setItemDescEn] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCost, setItemCost] = useState('');
  const [itemUnit, setItemUnit] = useState('وجبة');
  const [itemCategory, setItemCategory] = useState<CategoryId>(categories[0]?.id || 'shawarma');
  const [itemStock, setItemStock] = useState('-1');
  const [itemAvailable, setItemAvailable] = useState(true);
  const [itemPinned, setItemPinned] = useState(false);
  const [itemBogo, setItemBogo] = useState(false);
  const [itemImage, setItemImage] = useState('');
  const [itemImgInfo, setItemImgInfo] = useState('');
  const [itemImgErr, setItemImgErr] = useState('');
  const [itemImgUploading, setItemImgUploading] = useState(false);
  const [confirmDeleteItemImg, setConfirmDeleteItemImg] = useState(false);
  const [confirmDeleteItemImgId, setConfirmDeleteItemImgId] = useState<string | null>(null);
  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);
  const [itemMsg, setItemMsg] = useState('');
  const [itemErr, setItemErr] = useState('');
  const [itemSaving, setItemSaving] = useState(false);
  const [filterCat, setFilterCat] = useState<string>('all');

  const handleCatImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCatImgErr('');
    setCatMsg('');
    setCatImgUploading(true);
    try {
      const oldUrl = catImage;
      const uploaded = await uploadImageToR2(file, MAX_MENU_IMAGE_BYTES);
      if (!uploaded.ok) {
        setCatImgErr(uploaded.error);
        return;
      }
      if (isManagedR2Url(oldUrl) && oldUrl !== uploaded.url) {
        void deleteImageFromR2(oldUrl);
      }
      setCatImage(uploaded.url);
      setCatImgInfo(`${(file.size / 1024).toFixed(0)} KB · R2`);
      setConfirmDeleteCatImg(false);
    } finally {
      setCatImgUploading(false);
    }
  };

  const handleDeleteCatFormImage = async () => {
    if (isManagedR2Url(catImage)) {
      await deleteImageFromR2(catImage);
    }
    setCatImage('');
    setCatImgInfo('');
    setConfirmDeleteCatImg(false);
    if (editingCat) {
      updateCategory(editingCat.id, { image: '' });
    }
  };

  const handleItemImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setItemImgErr('');
    setItemMsg('');
    setItemImgUploading(true);
    try {
      const oldUrl = itemImage;
      const uploaded = await uploadImageToR2(file, MAX_MENU_IMAGE_BYTES);
      if (!uploaded.ok) {
        setItemImgErr(uploaded.error);
        return;
      }
      if (isManagedR2Url(oldUrl) && oldUrl !== uploaded.url) {
        void deleteImageFromR2(oldUrl);
      }
      setItemImage(uploaded.url);
      setItemImgInfo(`${(file.size / 1024).toFixed(0)} KB · R2`);
      setConfirmDeleteItemImg(false);
    } finally {
      setItemImgUploading(false);
    }
  };

  const handleDeleteItemFormImage = async () => {
    if (isManagedR2Url(itemImage)) {
      await deleteImageFromR2(itemImage);
    }
    setItemImage('');
    setItemImgInfo('');
    setConfirmDeleteItemImg(false);
    if (editingItem) {
      updateMenuItem(editingItem.id, { image: '' });
    }
  };

  const resetCatForm = () => {
    setEditingCat(null);
    setCatName('');
    setCatNameEn('');
    setCatSub('');
    setCatSort(String(categories.length + 1));
    setCatImage('');
    setCatImgInfo('');
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setCatMsg('');
    const payload = {
      name: catName,
      nameEn: catNameEn,
      subtitle: catSub,
      sort: Number(catSort) || 1,
      image: catImage || undefined,
    };
    const res = editingCat ? updateCategory(editingCat.id, payload) : addCategory(payload);
    if (!res.ok) {
      setCatMsg(res.error || t('تعذر حفظ القسم.', 'Could not save category.'));
      return;
    }
    resetCatForm();
    setCatMsg(t('تم حفظ القسم بنجاح.', 'Category saved.'));
    window.setTimeout(() => setCatMsg(''), 2500);
  };

  const resetItemForm = () => {
    setEditingItem(null);
    setItemName('');
    setItemNameEn('');
    setItemDesc('');
    setItemDescEn('');
    setItemPrice('');
    setItemCost('');
    setItemUnit('وجبة');
    setItemCategory(categories[0]?.id || 'shawarma');
    setItemStock('-1');
    setItemAvailable(true);
    setItemPinned(false);
    setItemBogo(false);
    setItemImage('');
    setItemImgInfo('');
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setItemMsg('');
    setItemErr('');
    const stockNum = Number(itemStock);
    const parsedPrice = Number(itemPrice);
    const parsedCost =
      itemCost.trim() !== '' && !Number.isNaN(Number(itemCost)) && Number(itemCost) >= 0
        ? Number(itemCost)
        : undefined;
    if (!itemName.trim()) {
      setItemErr(t('اسم الصنف بالعربي مطلوب.', 'Arabic name is required.'));
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setItemErr(t('سعر الصنف غير صالح.', 'Invalid price.'));
      return;
    }
    const payload = {
      name: itemName,
      nameEn: itemNameEn,
      desc: itemDesc,
      descEn: itemDescEn,
      price: parsedPrice,
      cost: parsedCost,
      unit: itemUnit,
      category: itemCategory,
      stockQuantity: Number.isNaN(stockNum) ? -1 : stockNum,
      isAvailable: itemAvailable,
      pinnedBestSeller: itemPinned,
      bogoOffer: itemBogo,
      image: itemImage || undefined,
    };

    setItemSaving(true);
    try {
      const apiRes = await saveProductToDb({
        ...(editingItem ? { id: editingItem.id } : {}),
        name_ar: itemName.trim(),
        name_en: itemNameEn.trim(),
        desc_ar: itemDesc.trim(),
        desc_en: itemDescEn.trim(),
        ...payload,
      });
      if (!apiRes.ok) {
        setItemErr(apiRes.error || t('فشل حفظ الصنف في قاعدة البيانات.', 'Failed to save item to database.'));
        return;
      }

      const res = editingItem ? updateMenuItem(editingItem.id, payload) : addMenuItem(payload);
      if (!res.ok) {
        setItemErr(res.error || t('تعذر حفظ الصنف.', 'Could not save item.'));
        return;
      }
      resetItemForm();
      setItemMsg(t('تم الحفظ بنجاح', 'Saved successfully!'));
      window.setTimeout(() => setItemMsg(''), 3500);
    } finally {
      setItemSaving(false);
    }
  };

  const displayedItems = menuItems.filter((m) => filterCat === 'all' || m.category === filterCat);

  const handleToggleBestSellersFirst = async (checked: boolean) => {
    updateRestaurantSettings({ showBestSellersFirst: checked });
    await saveConfigToServer({ showBestSellersFirst: checked });
    setMenuPrefMsg(t('تم تحديث ترتيب عرض الأكثر مبيعاً.', 'Best sellers display preference saved.'));
    window.setTimeout(() => setMenuPrefMsg(''), 2500);
  };

  const handleToggleAutoTranslate = async (checked: boolean) => {
    updateRestaurantSettings({ autoTranslateEnabled: checked });
    await saveConfigToServer({ autoTranslateEnabled: checked });
    setMenuPrefMsg(t('تم تحديث إعداد الترجمة التلقائية.', 'Auto-translate preference saved.'));
    window.setTimeout(() => setMenuPrefMsg(''), 2500);
  };

  const handleTranslateField = async (
    key: 'catName' | 'itemName' | 'itemDesc',
    sourceText: string,
    setter: (val: string) => void
  ) => {
    if (!sourceText.trim()) return;
    setTranslatingField(key);
    try {
      const res = await autoTranslateText(sourceText, 'ar', 'en');
      if (res.translatedText) {
        setter(res.translatedText);
      } else {
        setter('');
        setMenuPrefMsg(t('فشلت الترجمة، اكتبها يدويا', 'Translation failed, type manually.'));
        window.setTimeout(() => setMenuPrefMsg(''), 3000);
      }
    } finally {
      setTranslatingField(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Menu Preferences Bar (#2, #23) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold text-[#12100E]">
            <input
              type="checkbox"
              checked={restaurantSettings.showBestSellersFirst !== false}
              onChange={(e) => void handleToggleBestSellersFirst(e.target.checked)}
              className="h-4 w-4 accent-[#0D0C0B]"
            />
            <span>{t('إظهار قسم الأكثر مبيعاً أولاً في المنيو', 'Show Best Sellers Section First in Menu')}</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold text-[#12100E]">
            <input
              type="checkbox"
              checked={restaurantSettings.autoTranslateEnabled !== false}
              onChange={(e) => void handleToggleAutoTranslate(e.target.checked)}
              className="h-4 w-4 accent-[#0D0C0B]"
            />
            <span>{t('تفعيل الترجمة التلقائية للإنجليزية', 'Enable Auto-Translation to English')}</span>
          </label>
        </div>
        {menuPrefMsg && <span className="text-xs font-extrabold text-[#1B6B3A]">{menuPrefMsg}</span>}
      </div>

      {/* Categories CRUD */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSaveCategory}
          className="space-y-3.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-base font-black text-[#12100E]">
              <Layers className="h-4.5 w-4.5 text-[#9C6F14]" />
              <span>
                {editingCat ? t('تعديل قسم', 'Edit Category') : t('إضافة قسم جديد', 'Add Category')}
              </span>
            </h2>
            {editingCat && (
              <button
                type="button"
                onClick={resetCatForm}
                className="text-xs font-bold text-[#9E1C22] hover:underline"
              >
                {t('إلغاء', 'Cancel')}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder={t('اسم القسم (عربي) *', 'Name (Arabic) *')}
              className="gb-input"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                dir="ltr"
                value={catNameEn}
                onChange={(e) => setCatNameEn(e.target.value)}
                placeholder="Name (English)"
                className="gb-input text-left flex-1"
              />
              {restaurantSettings.autoTranslateEnabled !== false && (
                <button
                  type="button"
                  disabled={!catName.trim() || translatingField === 'catName'}
                  onClick={() => void handleTranslateField('catName', catName, setCatNameEn)}
                  title={t('ترجمة تلقائية للإنجليزية', 'Auto-translate to English')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#D4A43A]/45 bg-[#FAF6EE] px-2.5 py-2.5 text-[11px] font-black text-[#9C6F14] disabled:opacity-45"
                >
                  {translatingField === 'catName' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Languages className="h-3.5 w-3.5" />
                  )}
                  <span>{t('ترجمة', 'Translate')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <input
              type="text"
              value={catSub}
              onChange={(e) => setCatSub(e.target.value)}
              placeholder={t('وصف قصير للقسم', 'Short subtitle')}
              className="gb-input col-span-2"
            />
            <input
              type="number"
              min={1}
              value={catSort}
              onChange={(e) => setCatSort(e.target.value)}
              placeholder={t('الترتيب', 'Order')}
              className="gb-input font-mono-num"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3.5 py-2 text-xs font-extrabold hover:border-[#D4A43A]">
                {catImgUploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9C6F14]" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-[#9C6F14]" />
                )}
                <span>
                  {catImgUploading
                    ? t('جاري الرفع...', 'Uploading...')
                    : t('رفع صورة القسم (PNG/JPG/WEBP - يتم التحسين تلقائياً)', 'Upload Category Image (Auto-optimized)')}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={catImgUploading}
                  onChange={handleCatImageUpload}
                  className="hidden"
                />
              </label>
              {catImgInfo && <span className="font-mono-num text-[11px] font-bold text-[#1B6B3A]">{catImgInfo}</span>}
              {catImage && (
                <div className="flex items-center gap-2">
                  <img src={catImage} alt="" className="h-10 w-10 rounded-lg object-cover border border-[#12100E]/10" />
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCatImg(true)}
                    className="rounded-lg border border-[#9E1C22]/25 bg-white px-2.5 py-1 text-[11px] font-bold text-[#9E1C22]"
                  >
                    {t('حذف الصورة', 'Delete Image')}
                  </button>
                </div>
              )}
            </div>

            {confirmDeleteCatImg && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#9E1C22]/30 bg-[#9E1C22]/8 px-3 py-2 text-xs">
                <span className="font-extrabold text-[#9E1C22]">
                  {t('هل أنت متأكد من الحذف؟', 'Are you sure you want to delete?')}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDeleteCatFormImage}
                    className="rounded-lg bg-[#9E1C22] px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    {t('نعم، احذف', 'Yes, Delete')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCatImg(false)}
                    className="rounded-lg border border-[#12100E]/15 bg-white px-2.5 py-1 text-[11px] font-bold"
                  >
                    {t('إلغاء', 'Cancel')}
                  </button>
                </div>
              </div>
            )}

            {catImgErr && <p className="text-xs font-extrabold text-[#9E1C22]">{catImgErr}</p>}
          </div>

          {catMsg && <p className="text-xs font-bold text-[#1B6B3A]">{catMsg}</p>}

          <button
            type="submit"
            disabled={catImgUploading}
            className="w-full rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-extrabold text-[#D4A43A] disabled:opacity-60"
          >
            {editingCat ? t('حفظ تعديل القسم', 'Save Category') : t('إضافة قسم', 'Add Category')}
          </button>
        </form>

        <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-7">
          <h3 className="text-sm font-black text-[#12100E]">
            {t('أقسام المنيو الحالية', 'Current Categories')} ({categories.length})
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="space-y-2 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {cat.image ? (
                      <img
                        src={cat.image}
                        alt={cat.name}
                        className="h-11 w-11 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#12100E]/10 bg-white text-[10px] font-bold text-[#12100E]/45">
                        {t('بدون', 'No Img')}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-black text-[#12100E]">
                        #{cat.sort} · {lang === 'en' ? cat.nameEn : cat.name}
                      </p>
                      <p className="truncate text-[11px] text-[#12100E]/60">
                        {lang === 'en' ? cat.name : cat.nameEn}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {cat.image && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCatImgId(cat.id)}
                        className="rounded-lg border border-[#9E1C22]/25 bg-white px-2 py-1 text-[10px] font-bold text-[#9E1C22]"
                        title={t('حذف الصورة', 'Delete Image')}
                      >
                        {t('حذف الصورة', 'Del Img')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCat(cat);
                        setCatName(cat.name);
                        setCatNameEn(cat.nameEn);
                        setCatSub(cat.subtitle);
                        setCatSort(String(cat.sort));
                        setCatImage(cat.image);
                        setConfirmDeleteCatImg(false);
                      }}
                      className="rounded-lg border border-[#12100E]/12 bg-white p-1.5"
                      aria-label={t('تعديل', 'Edit')}
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#9C6F14]" />
                    </button>
                    {categories.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCatId(cat.id)}
                        className="rounded-lg border border-[#12100E]/12 bg-white p-1.5"
                        aria-label={t('حذف', 'Delete')}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[#9E1C22]" />
                      </button>
                    )}
                  </div>
                </div>

                {confirmDeleteCatImgId === cat.id && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#9E1C22]/30 bg-white px-2.5 py-1.5 text-[11px]">
                    <span className="font-bold text-[#9E1C22]">
                      {t('هل أنت متأكد من الحذف؟', 'Confirm image delete?')}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteImageFromR2(cat.image);
                          updateCategory(cat.id, { image: '' });
                          if (editingCat?.id === cat.id) setCatImage('');
                          setConfirmDeleteCatImgId(null);
                        }}
                        className="rounded bg-[#9E1C22] px-2 py-0.5 font-bold text-white"
                      >
                        {t('حذف', 'Delete')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCatImgId(null)}
                        className="rounded border border-[#12100E]/15 px-2 py-0.5 font-bold"
                      >
                        {t('إلغاء', 'Cancel')}
                      </button>
                    </div>
                  </div>
                )}

                {confirmDeleteCatId === cat.id && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#9E1C22]/30 bg-white px-2.5 py-1.5 text-[11px]">
                    <span className="font-bold text-[#9E1C22]">
                      {t('هل أنت متأكد من الحذف؟', 'Delete category?')}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          if (isManagedR2Url(cat.image)) {
                            await deleteImageFromR2(cat.image);
                          }
                          deleteCategory(cat.id);
                          setConfirmDeleteCatId(null);
                        }}
                        className="rounded bg-[#9E1C22] px-2 py-0.5 font-bold text-white"
                      >
                        {t('نعم', 'Yes')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCatId(null)}
                        className="rounded border border-[#12100E]/15 px-2 py-0.5 font-bold"
                      >
                        {t('إلغاء', 'Cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Menu Items CRUD */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSaveItem}
          className="space-y-3.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-[#12100E]">
              {editingItem
                ? t(`تعديل صنف: ${editingItem.name}`, 'Edit Menu Item')
                : t('إضافة صنف جديد للمنيو', 'Add New Menu Item')}
            </h2>
            {editingItem && (
              <button
                type="button"
                onClick={resetItemForm}
                className="text-xs font-bold text-[#9E1C22] hover:underline"
              >
                {t('إلغاء', 'Cancel')}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder={t('اسم الصنف (عربي) *', 'Item Name (AR) *')}
              className="gb-input"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                dir="ltr"
                value={itemNameEn}
                onChange={(e) => setItemNameEn(e.target.value)}
                placeholder="Item Name (EN)"
                className="gb-input text-left flex-1"
              />
              {restaurantSettings.autoTranslateEnabled !== false && (
                <button
                  type="button"
                  disabled={!itemName.trim() || translatingField === 'itemName'}
                  onClick={() => void handleTranslateField('itemName', itemName, setItemNameEn)}
                  title={t('ترجمة تلقائية للإنجليزية', 'Auto-translate to English')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#D4A43A]/45 bg-[#FAF6EE] px-2.5 py-2.5 text-[11px] font-black text-[#9C6F14] disabled:opacity-45"
                >
                  {translatingField === 'itemName' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Languages className="h-3.5 w-3.5" />
                  )}
                  <span>{t('ترجمة', 'Translate')}</span>
                </button>
              )}
            </div>
          </div>

          <textarea
            rows={2}
            value={itemDesc}
            onChange={(e) => setItemDesc(e.target.value)}
            placeholder={t('الوصف بالعربي...', 'Arabic description...')}
            className="gb-input resize-none"
          />
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              dir="ltr"
              value={itemDescEn}
              onChange={(e) => setItemDescEn(e.target.value)}
              placeholder="English description (optional)"
              className="gb-input text-left flex-1"
            />
            {restaurantSettings.autoTranslateEnabled !== false && (
              <button
                type="button"
                disabled={!itemDesc.trim() || translatingField === 'itemDesc'}
                onClick={() => void handleTranslateField('itemDesc', itemDesc, setItemDescEn)}
                title={t('ترجمة الوصف للإنجليزية', 'Auto-translate description')}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#D4A43A]/45 bg-[#FAF6EE] px-2.5 py-2.5 text-[11px] font-black text-[#9C6F14] disabled:opacity-45"
              >
                {translatingField === 'itemDesc' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Languages className="h-3.5 w-3.5" />
                )}
                <span>{t('ترجمة', 'Translate')}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="col-span-2">
              <label className="mb-1 block text-[11px] font-bold">{t('القسم', 'Category')}</label>
              <select
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value)}
                className="gb-input"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === 'en' ? c.nameEn : c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{t('سعر البيع', 'Sell Price')} *</label>
              <input
                type="number"
                required
                min={1}
                step="any"
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{t('تكلفة الصنف', 'Item Cost')}</label>
              <input
                type="number"
                min={0}
                step="any"
                placeholder={t('اختياري', 'Optional')}
                value={itemCost}
                onChange={(e) => setItemCost(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="mb-1 block text-[11px] font-bold">{t('الوحدة', 'Unit')}</label>
              <input
                type="text"
                value={itemUnit}
                onChange={(e) => setItemUnit(e.target.value)}
                className="gb-input"
              />
            </div>
          </div>

          {itemPrice.trim() !== '' &&
            itemCost.trim() !== '' &&
            !Number.isNaN(Number(itemPrice)) &&
            !Number.isNaN(Number(itemCost)) && (() => {
              const sell = Number(itemPrice);
              const cost = Number(itemCost);
              const profit = Math.round((sell - cost) * 100) / 100;
              const pct = sell > 0 ? ((profit / sell) * 100).toFixed(1) : '0.0';
              const isLoss = profit < 0;
              return (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs font-extrabold ${
                    isLoss
                      ? 'border-red-200 bg-red-50 text-red-700'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {isLoss
                    ? t(
                        `هامش الربح المتوقع: ${profit} ج - نسبة ${pct}% ⚠️ خسارة! زود سعر البيع`,
                        `Expected Margin: ${profit} EGP (${pct}%) ⚠️ Loss! Increase selling price`
                      )
                    : t(
                        `هامش الربح المتوقع: +${profit} ج - نسبة ${pct}%`,
                        `Expected Profit Margin: +${profit} EGP (${pct}%)`
                      )}
                </div>
              );
            })()}

          <div className="flex flex-col justify-end gap-1.5">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-2.5 text-xs font-extrabold hover:border-[#D4A43A]">
              {itemImgUploading ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#9C6F14]" />
              ) : (
                <ImagePlus className="h-4 w-4 text-[#9C6F14]" />
              )}
              <span className="truncate">
                {itemImgUploading
                  ? t('جاري الرفع...', 'Uploading...')
                  : t('صورة الصنف (PNG/JPG/WEBP - يتم التحسين تلقائياً)', 'Upload Image (Auto-optimized)')}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={itemImgUploading}
                onChange={handleItemImageUpload}
                className="hidden"
              />
            </label>
          </div>

          {itemImgErr && <p className="text-xs font-extrabold text-[#9E1C22]">{itemImgErr}</p>}

          {(itemImage || itemImgInfo) && (
            <div className="space-y-2 rounded-xl bg-[#FAF6EE] p-2.5">
              <div className="flex items-center gap-3">
                {itemImage && (
                  <img
                    src={itemImage}
                    alt=""
                    className="h-12 w-12 rounded-lg border border-[#12100E]/10 object-cover"
                  />
                )}
                <div className="text-[11px] font-bold text-[#1B6B3A]">
                  {t('تم رفع الصورة بنجاح', 'Image uploaded')} {itemImgInfo && `· ${itemImgInfo}`}
                </div>
                {itemImage && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteItemImg(true)}
                    className="mr-auto rounded-lg border border-[#9E1C22]/25 bg-white px-2.5 py-1 text-[11px] font-bold text-[#9E1C22]"
                  >
                    {t('حذف الصورة', 'Delete Image')}
                  </button>
                )}
              </div>

              {confirmDeleteItemImg && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#9E1C22]/30 bg-white px-2.5 py-1.5 text-xs">
                  <span className="font-extrabold text-[#9E1C22]">
                    {t('هل أنت متأكد من الحذف؟', 'Are you sure you want to delete?')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDeleteItemFormImage}
                      className="rounded bg-[#9E1C22] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      {t('نعم، احذف', 'Yes, Delete')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteItemImg(false)}
                      className="rounded border border-[#12100E]/15 px-2.5 py-1 text-[11px] font-bold"
                    >
                      {t('إلغاء', 'Cancel')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3 text-xs font-bold">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={itemAvailable}
                onChange={(e) => setItemAvailable(e.target.checked)}
                className="accent-[#0D0C0B]"
              />
              <span>{t('متاح للطلب (ON)', 'Available (ON)')}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={itemPinned}
                onChange={(e) => setItemPinned(e.target.checked)}
                className="accent-[#0D0C0B]"
              />
              <span>{t('تثبيت في الأكثر مبيعاً', 'Pin to Best Sellers')}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={itemBogo}
                onChange={(e) => setItemBogo(e.target.checked)}
                className="accent-[#0D0C0B]"
              />
              <span>{t('تفعيل عرض 1+1', '1+1 Free Offer')}</span>
            </label>
          </div>

          {itemMsg && <p className="text-xs font-bold text-[#1B6B3A]">{itemMsg}</p>}
          {itemErr && <p className="text-xs font-bold text-[#9E1C22]">{itemErr}</p>}
          {itemSaving && <p className="text-xs font-bold text-[#9C6F14]">{t('جاري الحفظ في قاعدة البيانات...', 'Saving to database...')}</p>}

          <button
            type="submit"
            disabled={itemImgUploading}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#D4A43A] py-3 text-xs font-black text-[#0D0C0B] disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>{editingItem ? t('حفظ التعديلات', 'Save Changes') : t('إضافة صنف', 'Add Item')}</span>
          </button>
        </form>

        {/* Menu Items Quick Control List */}
        <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-black text-[#12100E]">
              {t('إدارة الأصناف والكميات', 'Manage Items & Availability')} ({displayedItems.length})
            </h3>
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="gb-input !w-auto !py-1.5 text-xs"
            >
              <option value="all">{t('كل الأقسام', 'All Categories')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'en' ? c.nameEn : c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-[620px] space-y-2.5 overflow-y-auto pr-1">
            {displayedItems.map((item) => {
              const soldOut = !item.isAvailable || item.stockQuantity === 0;
              return (
                <div
                  key={item.id}
                  className={`space-y-2 rounded-xl border p-3 ${
                    soldOut
                      ? 'border-[#12100E]/10 bg-[#FAF6EE]/60 opacity-75'
                      : 'border-[#12100E]/10 bg-[#FAF6EE]'
                  }`}
                >
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      {item.image && (
                        <img
                          src={item.image}
                          alt={item.name}
                          className="h-12 w-12 shrink-0 rounded-lg object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-[#12100E]">
                          {lang === 'en' ? item.nameEn || item.name : item.name}
                        </p>
                        <p className="font-mono-num text-[11px] font-bold text-[#9C6F14]">
                          {formatEgp(item.price, lang)} ·{' '}
                          {!soldOut ? t('متاح للطلب', 'Available') : t('غير متاح', 'Unavailable')}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleItemAvailability(item.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-black transition ${
                          !soldOut
                            ? 'bg-[#1B6B3A] text-white'
                            : 'bg-[#9E1C22] text-white'
                        }`}
                      >
                        {!soldOut ? t('متاح', 'Available') : t('نفذت الكمية', 'Sold Out')}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleItemPinnedBestSeller(item.id)}
                        title={t('تثبيت بالأكثر مبيعاً', 'Pin Best Seller')}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                          item.pinnedBestSeller
                            ? 'border-[#D4A43A] bg-[#0D0C0B] text-[#D4A43A]'
                            : 'border-[#12100E]/15 bg-white text-[#12100E]/65'
                        }`}
                      >
                        <Pin className="h-3 w-3" />
                        <span>{t('تثبيت', 'Pin')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleItemBogoOffer(item.id)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                          item.bogoOffer
                            ? 'border-[#9E1C22] bg-[#9E1C22] text-white'
                            : 'border-[#12100E]/15 bg-white text-[#12100E]/65'
                        }`}
                      >
                        1+1
                      </button>

                      {item.image && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteItemImgId(item.id)}
                          className="rounded-lg border border-[#9E1C22]/25 bg-white px-2 py-1 text-[10px] font-bold text-[#9E1C22]"
                          title={t('حذف الصورة', 'Delete Image')}
                        >
                          {t('حذف الصورة', 'Del Img')}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(item);
                          setItemName(item.name);
                          setItemNameEn(item.nameEn || '');
                          setItemDesc(item.desc);
                          setItemDescEn(item.descEn || '');
                          setItemPrice(String(item.price));
                          setItemCost(typeof item.cost === 'number' ? String(item.cost) : '');
                          setItemUnit(item.unit);
                          setItemCategory(item.category);
                          setItemStock(String(item.stockQuantity));
                          setItemAvailable(item.isAvailable);
                          setItemPinned(Boolean(item.pinnedBestSeller));
                          setItemBogo(Boolean(item.bogoOffer));
                          setItemImage(item.image || '');
                          setConfirmDeleteItemImg(false);
                        }}
                        className="rounded-lg border border-[#12100E]/15 bg-white p-1.5"
                        aria-label={t('تعديل', 'Edit')}
                      >
                        <Edit3 className="h-3.5 w-3.5 text-[#9C6F14]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteItemId(item.id)}
                        className="rounded-lg border border-[#12100E]/15 bg-white p-1.5"
                        aria-label={t('حذف', 'Delete')}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[#9E1C22]" />
                      </button>
                    </div>
                  </div>

                  {confirmDeleteItemImgId === item.id && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-[#9E1C22]/30 bg-white px-3 py-1.5 text-[11px]">
                      <span className="font-bold text-[#9E1C22]">
                        {t('هل أنت متأكد من الحذف؟', 'Delete item image?')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteImageFromR2(item.image);
                            updateMenuItem(item.id, { image: '' });
                            if (editingItem?.id === item.id) setItemImage('');
                            setConfirmDeleteItemImgId(null);
                          }}
                          className="rounded bg-[#9E1C22] px-2.5 py-0.5 font-bold text-white"
                        >
                          {t('حذف', 'Delete')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteItemImgId(null)}
                          className="rounded border border-[#12100E]/15 px-2.5 py-0.5 font-bold"
                        >
                          {t('إلغاء', 'Cancel')}
                        </button>
                      </div>
                    </div>
                  )}

                  {confirmDeleteItemId === item.id && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-[#9E1C22]/30 bg-white px-3 py-1.5 text-[11px]">
                      <span className="font-bold text-[#9E1C22]">
                        {t('هل أنت متأكد من الحذف؟', 'Delete menu item?')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            setItemErr('');
                            const delRes = await deleteProductFromDb(item.id);
                            if (!delRes.ok) {
                              setItemErr(delRes.error || t('فشل حذف الصنف من قاعدة البيانات.', 'Failed to delete item from database.'));
                              setConfirmDeleteItemId(null);
                              return;
                            }
                            if (isManagedR2Url(item.image)) {
                              await deleteImageFromR2(item.image);
                            }
                            deleteMenuItem(item.id);
                            setConfirmDeleteItemId(null);
                          }}
                          className="rounded bg-[#9E1C22] px-2.5 py-0.5 font-bold text-white"
                        >
                          {t('نعم', 'Yes')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteItemId(null)}
                          className="rounded border border-[#12100E]/15 px-2.5 py-0.5 font-bold"
                        >
                          {t('إلغاء', 'Cancel')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== 2. HOMEPAGE CAROUSEL & CUSTOMIZATION PANEL ==================== */
export function AdminHomepagePanel() {
  const {
    restaurantSettings,
    branches,
    updateRestaurantSettings,
    saveBrandingToServer,
    deleteBrandingLogo,
    saveWelcomeMessageToServer,
    saveConfigToServer,
  } = useStore();
  const { t } = useLanguage();

  const [branchesCount, setBranchesCount] = useState(
    String(restaurantSettings.homeBranchesCount || branches.length)
  );
  const [heroTitleAr, setHeroTitleAr] = useState(restaurantSettings.heroTitleAr);
  const [heroTitleEn, setHeroTitleEn] = useState(restaurantSettings.heroTitleEn);
  const [heroSubtitleAr, setHeroSubtitleAr] = useState(restaurantSettings.heroSubtitleAr);
  const [heroSubtitleEn, setHeroSubtitleEn] = useState(restaurantSettings.heroSubtitleEn);
  const [splashSubtitleAr, setSplashSubtitleAr] = useState(
    restaurantSettings.splashSubtitleAr || 'الطعم الدمشقي الفاخر'
  );
  const [splashSubtitleEn, setSplashSubtitleEn] = useState(
    restaurantSettings.splashSubtitleEn || 'Authentic Damascene Taste'
  );
  const [foundingText, setFoundingText] = useState(
    restaurantSettings.foundingText || 'منذ 1986'
  );
  const [showFoundingText, setShowFoundingText] = useState(
    restaurantSettings.showFoundingText !== false
  );
  const [welcomeMessageAr, setWelcomeMessageAr] = useState(
    restaurantSettings.welcomeMessageAr || 'أهلا بيك في مطعم النمر'
  );
  const [logoUrl, setLogoUrl] = useState<string>(restaurantSettings.logoUrl || '');
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoMsg, setLogoMsg] = useState('');
  const [logoErr, setLogoErr] = useState('');
  const [confirmDeleteLogo, setConfirmDeleteLogo] = useState(false);

  const [hotlineVal, setHotlineVal] = useState(restaurantSettings.hotline || '12554');
  const [showHotlineVal, setShowHotlineVal] = useState(restaurantSettings.showHotline !== false);
  const [hotlineError, setHotlineError] = useState('');

  const [fbLink, setFbLink] = useState(restaurantSettings.socialLinks?.facebook || '');
  const [fbEnabled, setFbEnabled] = useState(Boolean(restaurantSettings.socialLinks?.facebookEnabled));
  const [igLink, setIgLink] = useState(restaurantSettings.socialLinks?.instagram || '');
  const [igEnabled, setIgEnabled] = useState(Boolean(restaurantSettings.socialLinks?.instagramEnabled));
  const [ttLink, setTtLink] = useState(restaurantSettings.socialLinks?.tiktok || '');
  const [ttEnabled, setTtEnabled] = useState(Boolean(restaurantSettings.socialLinks?.tiktokEnabled));
  const [ytLink, setYtLink] = useState(restaurantSettings.socialLinks?.youtube || '');
  const [ytEnabled, setYtEnabled] = useState(Boolean(restaurantSettings.socialLinks?.youtubeEnabled));
  const [tgLink, setTgLink] = useState(restaurantSettings.socialLinks?.telegram || '');
  const [tgEnabled, setTgEnabled] = useState(Boolean(restaurantSettings.socialLinks?.telegramEnabled));

  useEffect(() => {
    setFbLink(restaurantSettings.socialLinks?.facebook || '');
    setFbEnabled(Boolean(restaurantSettings.socialLinks?.facebookEnabled));
    setIgLink(restaurantSettings.socialLinks?.instagram || '');
    setIgEnabled(Boolean(restaurantSettings.socialLinks?.instagramEnabled));
    setTtLink(restaurantSettings.socialLinks?.tiktok || '');
    setTtEnabled(Boolean(restaurantSettings.socialLinks?.tiktokEnabled));
    setYtLink(restaurantSettings.socialLinks?.youtube || '');
    setYtEnabled(Boolean(restaurantSettings.socialLinks?.youtubeEnabled));
    setTgLink(restaurantSettings.socialLinks?.telegram || '');
    setTgEnabled(Boolean(restaurantSettings.socialLinks?.telegramEnabled));
  }, [restaurantSettings.socialLinks]);

  const [slides, setSlides] = useState<HeroSlide[]>(restaurantSettings.heroSlides || []);
  const [newSlideUrl, setNewSlideUrl] = useState('');
  const [newSlideCaption, setNewSlideCaption] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoMsg('');
    setLogoErr('');
    setConfirmDeleteLogo(false);

    const validation = validateImageFile(file, MAX_LOGO_BYTES);
    if (!validation.ok) {
      setLogoErr(validation.error);
      return;
    }

    setLogoUploading(true);
    try {
      const brandRes = await saveBrandingToServer({
        restaurantName: heroTitleAr.trim() || restaurantSettings.heroTitleAr,
        restaurantNameEn: heroTitleEn.trim() || restaurantSettings.heroTitleEn,
        logoFile: file,
      });

      if (!brandRes.ok) {
        setLogoErr(brandRes.error || t('تعذر رفع الشعار.', 'Could not upload logo.'));
        return;
      }

      if (brandRes.logoUrl) {
        setLogoUrl(brandRes.logoUrl);
      }
      setLogoMsg(t('تم رفع الشعار الجديد وتحديث جميع الشاشات بنجاح!', 'New logo uploaded & applied!'));
      window.setTimeout(() => {
        window.location.reload();
      }, 350);
    } catch {
      setLogoErr(t('تعذر تحميل صورة الشعار.', 'Could not upload logo.'));
    } finally {
      setLogoUploading(false);
    }
  };

  const handleConfirmDeleteLogo = async () => {
    setLogoErr('');
    setLogoMsg('');
    setLogoUploading(true);
    try {
      const delRes = await deleteBrandingLogo();
      if (!delRes.ok) {
        setLogoErr(delRes.error || t('تعذر حذف الشعار.', 'Failed to delete logo.'));
        return;
      }
      setLogoUrl('');
      setConfirmDeleteLogo(false);
      setLogoMsg(t('تم حذف الشعار والعودة للشعار الافتراضي.', 'Logo deleted & reset to default.'));
      window.setTimeout(() => {
        window.location.reload();
      }, 350);
    } finally {
      setLogoUploading(false);
    }
  };

  const handleUploadSlide = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || slides.length >= 10) return;
    try {
      const { dataUrl } = await compressUploadedImage(file, 1200, 180 * 1024);
      setSlides((prev) => [
        ...prev,
        { id: `slide_${Date.now()}`, imageUrl: dataUrl, caption: newSlideCaption.trim() || undefined },
      ]);
      setNewSlideCaption('');
    } catch {
      // ignore invalid
    }
  };

  const handleAddSlideUrl = () => {
    if (!newSlideUrl.trim() || slides.length >= 10) return;
    setSlides((prev) => [
      ...prev,
      {
        id: `slide_${Date.now()}`,
        imageUrl: newSlideUrl.trim(),
        caption: newSlideCaption.trim() || undefined,
      },
    ]);
    setNewSlideUrl('');
    setNewSlideCaption('');
  };

  const moveSlide = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= slides.length) return;
    const copy = [...slides];
    const [removed] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, removed);
    setSlides(copy);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanHotline = hotlineVal.trim();
    if (!cleanHotline) {
      setHotlineError(t('من فضلك أدخل رقم الخط الساخن', 'Please enter the hotline number'));
      return;
    }
    if (cleanHotline.length < 4) {
      setHotlineError(t('رقم الخط الساخن غير صحيح', 'Invalid hotline number'));
      return;
    }
    setHotlineError('');
    setSaving(true);
    setSavedMsg('');

    try {
      const nameChanged =
        heroTitleAr.trim() !== (restaurantSettings.heroTitleAr || '') ||
        heroTitleEn.trim() !== (restaurantSettings.heroTitleEn || '');

      const updatedPartial = {
        homeBranchesCount: Math.max(1, Number(branchesCount) || 1),
        heroTitleAr: heroTitleAr.trim(),
        heroTitleEn: heroTitleEn.trim(),
        heroSubtitleAr: heroSubtitleAr.trim(),
        heroSubtitleEn: heroSubtitleEn.trim(),
        splashSubtitleAr: splashSubtitleAr.trim(),
        splashSubtitleEn: splashSubtitleEn.trim(),
        foundingText: foundingText.trim(),
        showFoundingText,
        welcomeMessageAr: welcomeMessageAr.trim() || 'أهلا بيك في مطعم النمر',
        logoUrl: logoUrl.trim() || undefined,
        hotline: cleanHotline,
        showHotline: showHotlineVal,
        socialLinks: {
          facebook: fbLink.trim(),
          facebookEnabled: fbEnabled,
          instagram: igLink.trim(),
          instagramEnabled: igEnabled,
          tiktok: ttLink.trim(),
          tiktokEnabled: ttEnabled,
          youtube: ytLink.trim(),
          youtubeEnabled: ytEnabled,
          telegram: tgLink.trim(),
          telegramEnabled: tgEnabled,
        },
        heroSlides: slides.slice(0, 10),
      };

      const res = updateRestaurantSettings(updatedPartial);

      await apiFetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          welcome_message: updatedPartial.welcomeMessageAr,
          hotline: updatedPartial.hotline,
          facebook_enabled: fbEnabled ? 1 : 0,
          facebook_url: fbLink.trim(),
          instagram_enabled: igEnabled ? 1 : 0,
          instagram_url: igLink.trim(),
          tiktok_enabled: ttEnabled ? 1 : 0,
          tiktok_url: ttLink.trim(),
          youtube_enabled: ytEnabled ? 1 : 0,
          youtube_url: ytLink.trim(),
          telegram_enabled: tgEnabled ? 1 : 0,
          telegram_url: tgLink.trim(),
        }),
      });
      await saveConfigToServer(updatedPartial);

      let syncedBrandingOk = false;
      if (nameChanged) {
        const brandRes = await saveBrandingToServer({
          restaurantName: heroTitleAr.trim(),
          restaurantNameEn: heroTitleEn.trim(),
          logoUrl: logoUrl.trim() || undefined,
        });
        syncedBrandingOk = brandRes.ok;
      }

      if (res.ok) {
        setSavedMsg(
          t(
            'تم حفظ اسم المطعم والشعار والجملة الترحيبية وإعدادات الصفحة الرئيسية بنجاح.',
            'Restaurant name, logo, welcome message & homepage settings saved!'
          )
        );
        if (nameChanged && syncedBrandingOk) {
          window.setTimeout(() => {
            window.location.reload();
          }, 400);
        } else {
          window.setTimeout(() => setSavedMsg(''), 3500);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <Sparkles className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('اسم المطعم والشعار ونصوص البانر', 'Restaurant Name, Logo & Hero Text')}</span>
          </h2>

          {/* Logo Upload & Delete & Large Live Preview */}
          <div className="space-y-3 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-4">
            <div className="flex flex-wrap items-center gap-4">
              <img
                src={logoUrl || BRAND_LOGO}
                alt={heroTitleAr || t('شعار المطعم', 'Restaurant Logo')}
                className="h-24 w-24 shrink-0 rounded-2xl border-2 border-[#D4A43A]/60 bg-white object-cover shadow-md"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs font-black text-[#12100E]">
                  {t('صورة الشعار (Logo)', 'Restaurant Logo Image')}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-2 text-xs font-extrabold text-[#D4A43A]">
                    {logoUploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {logoUploading ? t('جاري الرفع...', 'Uploading...') : t('رفع شعار جديد', 'Upload New Logo')}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={logoUploading}
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={!logoUrl || logoUploading}
                    onClick={() => setConfirmDeleteLogo(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#9E1C22]/30 bg-white px-3.5 py-2 text-xs font-bold text-[#9E1C22] disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t('حذف الشعار', 'Delete Logo')}</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#12100E]/60">
                  {t('PNG أو JPG أو WEBP (بحد أقصى 2MB). يتم التحديث فوراً على الموقع والتطبيق.', 'PNG, JPG, or WEBP (Max 2MB). Updates website & PWA immediately.')}
                </p>
              </div>
            </div>

            {confirmDeleteLogo && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#9E1C22]/30 bg-[#9E1C22]/8 px-3 py-2 text-xs">
                <span className="font-extrabold text-[#9E1C22]">
                  {t('هل أنت متأكد من الحذف؟', 'Are you sure you want to delete?')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={logoUploading}
                    onClick={handleConfirmDeleteLogo}
                    className="rounded-lg bg-[#9E1C22] px-3 py-1 text-[11px] font-bold text-white"
                  >
                    {t('نعم، احذف الشعار', 'Yes, Delete')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteLogo(false)}
                    className="rounded-lg border border-[#12100E]/15 bg-white px-3 py-1 text-[11px] font-bold"
                  >
                    {t('إلغاء', 'Cancel')}
                  </button>
                </div>
              </div>
            )}

            {logoErr && (
              <p className="rounded-lg border border-[#9E1C22]/25 bg-[#9E1C22]/8 px-3 py-1.5 text-xs font-extrabold text-[#9E1C22]">
                {logoErr}
              </p>
            )}
            {logoMsg && (
              <p className="rounded-lg border border-[#1B6B3A]/25 bg-[#1B6B3A]/10 px-3 py-1.5 text-xs font-extrabold text-[#1B6B3A]">
                {logoMsg}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('عدد الفروع المعروض في الصفحة الرئيسية', 'Number of Branches Shown on Homepage')}
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={branchesCount}
              onChange={(e) => setBranchesCount(e.target.value)}
              className="gb-input font-mono-num"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold">{t('اسم المطعم / العنوان (عربي)', 'Restaurant Name / Title (AR)')}</label>
              <input
                type="text"
                value={heroTitleAr}
                onChange={(e) => setHeroTitleAr(e.target.value)}
                className="gb-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{t('اسم المطعم / العنوان (EN)', 'Restaurant Name / Title (EN)')}</label>
              <input
                type="text"
                dir="ltr"
                value={heroTitleEn}
                onChange={(e) => setHeroTitleEn(e.target.value)}
                className="gb-input text-left"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold">{t('النص الفرعي (عربي)', 'Hero Subtitle (AR)')}</label>
            <textarea
              rows={2}
              value={heroSubtitleAr}
              onChange={(e) => setHeroSubtitleAr(e.target.value)}
              className="gb-input resize-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">{t('النص الفرعي (إنجليزي)', 'Hero Subtitle (EN)')}</label>
            <textarea
              rows={2}
              dir="ltr"
              value={heroSubtitleEn}
              onChange={(e) => setHeroSubtitleEn(e.target.value)}
              className="gb-input resize-none text-left"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('الجملة الترحيبية في شاشة تسجيل الدخول', 'Login Screen Welcome Message')}
            </label>
            <textarea
              rows={2}
              value={welcomeMessageAr}
              onChange={(e) => setWelcomeMessageAr(e.target.value)}
              placeholder="أهلا بيك في مطعم النمر"
              className="gb-input resize-none"
            />
            <p className="mt-1 text-[11px] text-[#12100E]/60">
              {t('تظهر أعلى صفحة تسجيل الدخول للعملاء.', 'Displayed at the top of the customer login screen.')}
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3.5">
            <p className="text-xs font-black text-[#12100E]">
              {t('نصوص شاشة البداية وتاريخ التأسيس', 'Splash Screen & Founding Text')}
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold">
                  {t('العنوان الفرعي لشاشة البداية (عربي)', 'Splash Subtitle (AR)')}
                </label>
                <input
                  type="text"
                  value={splashSubtitleAr}
                  onChange={(e) => setSplashSubtitleAr(e.target.value)}
                  className="gb-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">
                  {t('العنوان الفرعي لشاشة البداية (EN)', 'Splash Subtitle (EN)')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={splashSubtitleEn}
                  onChange={(e) => setSplashSubtitleEn(e.target.value)}
                  className="gb-input text-left"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:items-end">
              <div>
                <label className="mb-1 block text-[11px] font-bold">
                  {t('نص التأسيس (مثال: منذ 1986)', 'Founding Text (e.g. Since 1986)')}
                </label>
                <input
                  type="text"
                  value={foundingText}
                  onChange={(e) => setFoundingText(e.target.value)}
                  placeholder="منذ 1986"
                  className="gb-input"
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#12100E]/10 bg-white px-3 py-2.5 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={showFoundingText}
                  onChange={(e) => setShowFoundingText(e.target.checked)}
                  className="h-4 w-4 accent-[#0D0C0B]"
                />
                <span>{t('إظهار نص التأسيس في الموقع وشاشة البداية', 'Show Founding Text')}</span>
              </label>
            </div>
          </div>
        </div>

        {/* Contact Numbers & Hotline Section (Under Hero Text, above Social Links/Slides) */}
        <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <Phone className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('أرقام التواصل والخط الساخن', 'Contact Numbers & Hotline')}</span>
          </h2>

          <div>
            <label className="mb-1 block text-xs font-bold flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-[#9C6F14]" />
              <span>{t('رقم الخط الساخن الخاص بالمطعم', 'Restaurant Hotline Number')}</span>
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={hotlineVal}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '');
                  setHotlineVal(val);
                  if (val && val.length >= 4) setHotlineError('');
                }}
                placeholder="مثال: 12554"
                className="gb-input font-mono-num text-left flex-1"
                dir="ltr"
              />
              <label className="flex items-center gap-2 cursor-pointer bg-[#FAF6EE] px-3.5 py-2.5 rounded-xl border border-[#12100E]/10 text-xs font-bold shrink-0">
                <input
                  type="checkbox"
                  checked={showHotlineVal}
                  onChange={(e) => setShowHotlineVal(e.target.checked)}
                  className="h-4 w-4 accent-[#0D0C0B]"
                />
                <span>{t('إظهار الخط الساخن في الموقع', 'Show Hotline on Website')}</span>
              </label>
            </div>
            {hotlineError && <p className="mt-1 text-xs font-extrabold text-[#9E1C22]">{hotlineError}</p>}
            <p className="mt-1 text-[11px] text-[#12100E]/60">
              {t('رقم من 4 إلى 6 أرقام يظهر في الهيدر، الفوتر، وزر الاتصال السريع.', '4-6 digits shown in header, footer, and call button.')}
            </p>
          </div>

          {/* Live Preview */}
          <div className="rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3 text-xs">
            <p className="font-bold text-[#12100E]/70 mb-1.5">{t('المعاينة الحية:', 'Live Preview:')}</p>
            <div className="inline-flex items-center gap-2 bg-[#0D0C0B] text-[#D4A43A] px-3.5 py-2 rounded-lg font-black font-mono-num">
              <Phone className="h-4 w-4" />
              <span>{hotlineVal || '12554'}</span>
              <span className="text-[10px] opacity-75">({showHotlineVal ? t('ظاهر في الموقع', 'Visible') : t('مخفي', 'Hidden')})</span>
            </div>
          </div>

          {/* Social Links inside the same Homepage Settings form */}
          <div className="space-y-3 border-t border-[#12100E]/10 pt-4">
            <h3 className="text-sm font-black text-[#12100E]">
              {t('روابط التواصل الاجتماعي', 'Social Media Links')}
            </h3>
            <div className="grid grid-cols-1 gap-2.5">
              {[
                {
                  key: 'facebook',
                  label: 'Facebook',
                  enabled: fbEnabled,
                  setEnabled: setFbEnabled,
                  val: fbLink,
                  setVal: setFbLink,
                  placeholder: 'https://facebook.com/...',
                  badgeClass: 'bg-[#1877F2] text-white',
                },
                {
                  key: 'instagram',
                  label: 'Instagram',
                  enabled: igEnabled,
                  setEnabled: setIgEnabled,
                  val: igLink,
                  setVal: setIgLink,
                  placeholder: 'https://instagram.com/...',
                  badgeClass: 'bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white',
                },
                {
                  key: 'tiktok',
                  label: 'TikTok',
                  enabled: ttEnabled,
                  setEnabled: setTtEnabled,
                  val: ttLink,
                  setVal: setTtLink,
                  placeholder: 'https://tiktok.com/@...',
                  badgeClass: 'bg-black text-white',
                },
                {
                  key: 'youtube',
                  label: 'YouTube',
                  enabled: ytEnabled,
                  setEnabled: setYtEnabled,
                  val: ytLink,
                  setVal: setYtLink,
                  placeholder: 'https://youtube.com/...',
                  badgeClass: 'bg-[#FF0000] text-white',
                },
                {
                  key: 'telegram',
                  label: 'Telegram',
                  enabled: tgEnabled,
                  setEnabled: setTgEnabled,
                  val: tgLink,
                  setVal: setTgLink,
                  placeholder: 'https://t.me/...',
                  badgeClass: 'bg-[#26A5E4] text-white',
                },
              ].map((item) => (
                <div key={item.key} className="space-y-1.5 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`inline-block h-3 w-3 rounded-full ${item.badgeClass}`} />
                      <label className="text-[11px] font-bold">{item.label}</label>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-extrabold">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) => item.setEnabled(e.target.checked)}
                        className="accent-[#0D0C0B]"
                      />
                      <span className={item.enabled ? 'text-[#1B6B3A]' : 'text-[#12100E]/55'}>
                        {item.enabled ? t('مفعّل', 'ON') : t('معطّل', 'OFF')}
                      </span>
                    </label>
                  </div>
                  <input
                    type="url"
                    dir="ltr"
                    value={item.val}
                    onChange={(e) => item.setVal(e.target.value)}
                    placeholder={item.placeholder}
                    className="gb-input text-left"
                  />
                  {item.enabled && !item.val.trim() && (
                    <p className="text-[11px] font-extrabold text-[#9E1C22]">
                      {t('حط اللينك الأول', 'Add link first')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Hero Slides (Up to 10) */}
        <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-[#12100E]">
              {t('صور السلايدر الرئيسي (حتى ١٠ صور)', 'Hero Carousel Images (Max 10)')}
            </h2>
            <span className="font-mono-num text-xs font-black text-[#9C6F14]">{slides.length} / 10</span>
          </div>

          <div className="space-y-2 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3">
            <input
              type="text"
              value={newSlideCaption}
              onChange={(e) => setNewSlideCaption(e.target.value)}
              placeholder={t('وصف اختياري للصورة (Caption)...', 'Optional image caption...')}
              className="gb-input"
            />
            <div className="flex flex-wrap gap-2">
              <label
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${
                  slides.length >= 10
                    ? 'pointer-events-none bg-[#12100E]/15 text-[#12100E]/45'
                    : 'bg-[#0D0C0B] text-[#D4A43A]'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t('رفع صورة جديدة', 'Upload Image')}</span>
                <input type="file" accept="image/*" onChange={handleUploadSlide} className="hidden" />
              </label>

              <div className="flex flex-1 gap-1.5">
                <input
                  type="url"
                  dir="ltr"
                  value={newSlideUrl}
                  onChange={(e) => setNewSlideUrl(e.target.value)}
                  placeholder="https://... or /src/assets/..."
                  className="gb-input text-left"
                />
                <button
                  type="button"
                  disabled={slides.length >= 10}
                  onClick={handleAddSlideUrl}
                  className="shrink-0 rounded-xl border border-[#12100E]/15 bg-white px-3 text-xs font-extrabold disabled:opacity-40"
                >
                  {t('إضافة رابط', 'Add URL')}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {slides.map((sl, idx) => (
              <div
                key={sl.id}
                className="overflow-hidden rounded-xl border border-[#12100E]/12 bg-[#FAF6EE]"
              >
                <img
                  src={sl.imageUrl}
                  alt={sl.caption || `Slide ${idx + 1}`}
                  className="h-24 w-full object-cover"
                />
                <div className="flex items-center justify-between gap-1 p-2 text-[11px]">
                  <span className="font-mono-num font-bold">#{idx + 1}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveSlide(idx, -1)}
                      disabled={idx === 0}
                      className="rounded bg-white p-1 disabled:opacity-30"
                      aria-label="Move back"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSlide(idx, 1)}
                      disabled={idx === slides.length - 1}
                      className="rounded bg-white p-1 disabled:opacity-30"
                      aria-label="Move next"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    {slides.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSlides((prev) => prev.filter((s) => s.id !== sl.id))}
                        className="rounded bg-white p-1 text-[#9E1C22]"
                        aria-label="Delete"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {savedMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{savedMsg}</p>}

      <button
        type="submit"
        disabled={saving}
        className="rounded-xl bg-[#D4A43A] px-8 py-3 text-xs font-black text-[#0D0C0B] hover:bg-[#E5B84B] disabled:opacity-60"
      >
        {saving ? t('جاري الحفظ...', 'Saving...') : t('حفظ إعدادات الصفحة الرئيسية', 'Save Homepage Changes')}
      </button>
    </form>
  );
}

/* ==================== 3. COUPONS & 1+1 OFFERS PANEL ==================== */
export function AdminCouponsOffersPanel() {
  const { coupons, menuItems, addCoupon, updateCoupon, deleteCoupon, toggleItemBogoOffer } =
    useStore();
  const { lang, t } = useLanguage();

  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discountValue, setDiscountValue] = useState('20');
  const [applyTo, setApplyTo] = useState<'whole_order' | 'specific_items'>('whole_order');
  const [targetItemIds, setTargetItemIds] = useState<string[]>([]);
  const [minOrder, setMinOrder] = useState('0');
  const [expiryDate, setExpiryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [usageLimit, setUsageLimit] = useState('100');
  const [msg, setMsg] = useState('');

  const toggleTargetItem = (itemId: string) => {
    setTargetItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const handleAddCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    if (applyTo === 'specific_items' && targetItemIds.length === 0) {
      setMsg(t('اختر صنفاً واحداً على الأقل لتطبيق الخصم عليه.', 'Select at least one menu item.'));
      return;
    }
    const res = addCoupon({
      code,
      discountType,
      discountValue: Number(discountValue),
      applyTo,
      targetItemIds: applyTo === 'specific_items' ? targetItemIds : [],
      minOrder: Number(minOrder) || 0,
      expiryDate,
      usageLimit: Math.max(1, Number(usageLimit) || 50),
      isActive: true,
    });
    if (!res.ok) {
      setMsg(res.error || t('تعذر إضافة الكود.', 'Could not create discount code.'));
      return;
    }
    setCode('');
    setTargetItemIds([]);
    setMsg(t('تم حفظ كود الخصم بنجاح.', 'Discount code created!'));
    window.setTimeout(() => setMsg(''), 2500);
  };

  const [showCouponForm, setShowCouponForm] = useState(true);
  const bogoItems = menuItems.filter((m) => m.bogoOffer);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Discount Codes CRUD */}
      <div className="space-y-4 lg:col-span-7">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <Tag className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('إدارة أكواد الخصم', 'Discount Codes')}</span>
          </h2>
          <button
            type="button"
            onClick={() => setShowCouponForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4A43A] px-4 py-2 text-xs font-black text-[#0D0C0B] hover:bg-[#E5B84B]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('إضافة كود خصم', 'Add Discount Code')}</span>
          </button>
        </div>

        {showCouponForm && (
        <form
          onSubmit={handleAddCoupon}
          className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
        >

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold">
                {t('اسم الكود', 'Code Name')}
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="SAVE20"
                className="gb-input font-mono-num text-left uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">
                {t('نوع الخصم', 'Discount Type')}
              </label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed')}
                className="gb-input"
              >
                <option value="percent">{t('نسبة مئوية (%)', 'Percentage (%)')}</option>
                <option value="fixed">{t('مبلغ ثابت (ج.م)', 'Fixed Amount (EGP)')}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">
                {t('قيمة الخصم', 'Discount Value')}
              </label>
              <input
                type="number"
                required
                min={1}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">
                {t('حد أدنى للطلب (اختياري)', 'Min Order (Optional)')}
              </label>
              <input
                type="number"
                min={0}
                value={minOrder}
                onChange={(e) => setMinOrder(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">
                {t('تاريخ الانتهاء', 'Expiry Date')}
              </label>
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">
                {t('حد الاستخدام', 'Usage Limit')}
              </label>
              <input
                type="number"
                min={1}
                value={usageLimit}
                onChange={(e) => setUsageLimit(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-[#12100E]/10 pt-3">
            <p className="text-xs font-extrabold text-[#12100E]">
              {t('نطاق تطبيق الخصم:', 'Apply Discount To:')}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setApplyTo('whole_order')}
                className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                  applyTo === 'whole_order'
                    ? 'border-[#0D0C0B] bg-[#0D0C0B] text-[#D4A43A]'
                    : 'border-[#12100E]/15 bg-[#FAF6EE] text-[#12100E]'
                }`}
              >
                {t('الطلب بالكامل', 'Whole Order')}
              </button>
              <button
                type="button"
                onClick={() => setApplyTo('specific_items')}
                className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                  applyTo === 'specific_items'
                    ? 'border-[#0D0C0B] bg-[#0D0C0B] text-[#D4A43A]'
                    : 'border-[#12100E]/15 bg-[#FAF6EE] text-[#12100E]'
                }`}
              >
                {t('أصناف محددة من المنيو', 'Specific Menu Items')}
              </button>
            </div>

            {applyTo === 'specific_items' && (
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] p-3">
                {menuItems.map((m) => {
                  const checked = targetItemIds.includes(m.id);
                  return (
                    <label
                      key={m.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs"
                    >
                      <span className="flex items-center gap-2 font-bold text-[#12100E]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTargetItem(m.id)}
                          className="h-3.5 w-3.5 accent-[#0D0C0B]"
                        />
                        <span>{lang === 'en' ? m.nameEn || m.name : m.name}</span>
                      </span>
                      <span className="font-mono-num text-[11px] font-black text-[#9C6F14]">
                        {formatEgp(m.price, lang)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {msg && (
            <p
              className={`text-xs font-bold ${
                msg.includes('تعذر') || msg.includes('اختر') || msg.includes('Select')
                  ? 'text-[#9E1C22]'
                  : 'text-[#1B6B3A]'
              }`}
            >
              {msg}
            </p>
          )}

          <button
            type="submit"
            className="rounded-xl bg-[#0D0C0B] px-5 py-2.5 text-xs font-extrabold text-[#D4A43A]"
          >
            {t('حفظ كود الخصم', 'Save Discount Code')}
          </button>
        </form>
        )}

        <div className="space-y-2.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
          <h3 className="text-sm font-black text-[#12100E]">
            {t('أكواد الخصم المسجلة', 'Saved Discount Codes')} ({coupons.length})
          </h3>
          {coupons.map((cpn) => (
            <div
              key={cpn.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3 text-xs"
            >
              <div>
                <span className="font-mono-num text-sm font-black text-[#9C6F14]">{cpn.code}</span>
                <span className="mx-1.5">·</span>
                <strong>
                  {cpn.discountType === 'percent'
                    ? `${cpn.discountValue}%`
                    : formatEgp(cpn.discountValue, lang)}
                </strong>
                <p className="mt-0.5 text-[11px] text-[#12100E]/65">
                  {cpn.applyTo === 'specific_items'
                    ? t(`${cpn.targetItemIds?.length || 0} أصناف محددة`, `${cpn.targetItemIds?.length || 0} specific items`)
                    : t('الطلب بالكامل', 'Whole Order')}{' '}
                  · {t('ينتهي:', 'Exp:')} {cpn.expiryDate} · {t('الاستخدام:', 'Used:')} {cpn.usedCount}/{cpn.usageLimit}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateCoupon(cpn.id, { isActive: !cpn.isActive })}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-black ${
                    cpn.isActive ? 'bg-[#1B6B3A] text-white' : 'bg-[#12100E]/15 text-[#12100E]'
                  }`}
                >
                  {cpn.isActive ? t('مفعّل', 'Active') : t('معطل', 'Paused')}
                </button>
                <button
                  type="button"
                  onClick={() => deleteCoupon(cpn.id)}
                  className="rounded-lg border border-[#12100E]/15 bg-white p-1.5 text-[#9E1C22]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 1+1 BOGO Offers Overview */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5">
        <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
          <Gift className="h-4.5 w-4.5 text-[#9E1C22]" />
          <span>{t('عروض ١+١ (اشترِ ١ واحصل على ١ مجاناً)', '1+1 BOGO Offers')}</span>
        </h2>
        <p className="text-xs text-[#12100E]/65">
          {t(
            'اضغط على أي صنف لتفعيل أو إيقاف عرض ١+١ فوراً على المنيو والفاتورة.',
            'Toggle 1+1 Free Offer on any menu item below.'
          )}
        </p>

        {bogoItems.length > 0 && (
          <div className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/8 p-3 text-xs font-extrabold text-[#9E1C22]">
            {t(`يوجد حالياً ${bogoItems.length} صنف بعرض ١+١ نشط`, `${bogoItems.length} active 1+1 items`)}
          </div>
        )}

        <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
          {menuItems.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] px-3 py-2 text-xs"
            >
              <span className="truncate font-bold text-[#12100E]">
                {lang === 'en' ? m.nameEn || m.name : m.name}
              </span>
              <button
                type="button"
                onClick={() => toggleItemBogoOffer(m.id)}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-black ${
                  m.bogoOffer
                    ? 'bg-[#9E1C22] text-white'
                    : 'border border-[#12100E]/15 bg-white text-[#12100E]/70'
                }`}
              >
                {m.bogoOffer ? t('١+١ نشط', '1+1 ON') : t('تفعيل ١+١', 'Enable 1+1')}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
