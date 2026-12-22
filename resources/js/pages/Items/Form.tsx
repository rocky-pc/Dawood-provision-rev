import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    ImagePlus,
    Loader2,
    Plus,
    Save,
    Sparkles,
    Tag,
    Trash2,
    Wand2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { LanguageOption, ModuleCapabilities, SharedPageProps } from '@/types';

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface FoodOptionValue {
    label: string;
    optionPrice: string | number;
}

interface FoodOptionGroup {
    name: string;
    type: 'single' | 'multi';
    min: string | number;
    max: string | number;
    required: boolean;
    values: FoodOptionValue[];
}

interface MatrixVariationRow {
    type: string;
    price: string | number;
    stock: string | number;
}

interface AttributeOptionChoice {
    attributeId: number;
    attributeName: string;
    valuesText: string;
}

interface ItemRecord {
    id: number;
    name: string;
    description?: string | null;
    store_id: number;
    category_id: number;
    sub_category_id?: number | null;
    store_category_id?: number | null;
    unit_id?: number | null;
    brand_id?: number | null;
    price: number;
    discount: number;
    discount_type: 'percent' | 'amount';
    stock: number;
    maximum_cart_quantity?: number | null;
    veg?: boolean;
    is_halal?: boolean;
    organic?: boolean;
    cutlery?: boolean;
    available_time_starts?: string | null;
    available_time_ends?: string | null;
    add_ons?: number[] | string | null;
    food_variations?: FoodOptionGroup[] | string | null;
    variations?: MatrixVariationRow[] | string | null;
    choice_options?: Array<{ name: string; title: string; options: string[] }> | string | null;
    attributes?: number[] | string | null;
    nutritions?: Array<{ nutrition: string }> | string[];
    allergies?: Array<{ allergy: string }> | string[];
    tags?: Array<{ tag: string }> | string[];
    tax_ids?: number[];
    video_link?: string | null;
    meta_title?: string | null;
    meta_description?: string | null;
    translations?: TranslationEntry[];
}

interface ItemFormProps {
    item?: ItemRecord | null;
    module?: { id: number; module_name: string; module_type: string } | null;
    moduleCapabilities?: Partial<ModuleCapabilities> | null;
    tempProduct?: boolean;
    galleryClone?: boolean;
    aiEnabled?: boolean;
    stores?: Array<{ id: number; name: string }>;
    categories?: Array<{ id: number; name: string; parent_id: number }>;
    storeCategories?: Array<{ id: number; name: string; store_id: number }>;
    units?: Array<{ id: number; unit: string }>;
    brands?: Array<{ id: number; name: string }>;
    attributes?: Array<{ id: number; name: string }>;
    addons?: Array<{ id: number; name: string; store_id: number; price: number }>;
    taxVats?: Array<{ id: number; name: string; tax_rate: number }>;
    productWiseTax?: boolean;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as
            | { message?: string; errors?: Record<string, string[]> | Array<{ message?: string }> }
            | undefined;
        if (data?.errors) {
            if (Array.isArray(data.errors) && data.errors[0]?.message) return data.errors[0].message;
            if (!Array.isArray(data.errors)) {
                const first = Object.keys(data.errors)[0];
                if (first && data.errors[first]?.[0]) return data.errors[first][0];
            }
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function parseJsonArray<T>(raw: T[] | string | null | undefined): T[] {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
        return [];
    }
}

function parseStringChips(raw: Array<{ nutrition?: string; allergy?: string; tag?: string }> | string[] | undefined, key: 'nutrition' | 'allergy' | 'tag'): string[] {
    if (!raw) return [];
    return raw
        .map((entry) => (typeof entry === 'string' ? entry : entry[key] ?? ''))
        .map((s) => s.trim())
        .filter(Boolean);
}

function ItemFormContent({
    item = null,
    module: propModule = null,
    moduleCapabilities = null,
    tempProduct = false,
    galleryClone = false,
    aiEnabled = true,
    stores = [],
    categories = [],
    storeCategories = [],
    units = [],
    brands = [],
    attributes = [],
    addons = [],
    taxVats = [],
    productWiseTax = false,
}: ItemFormProps) {
    const toast = useToast();
    const { languages, activeModule } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const caps = moduleCapabilities ?? activeModule?.capabilities;
    const effectiveModuleType = propModule?.module_type ?? activeModule?.module_type;
    const isFood = effectiveModuleType === 'food';
    const isEdit = Boolean(item?.id) && !galleryClone;

    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [saving, setSaving] = useState(false);

    // Multi-lang Name & Description
    const [names, setNames] = useState<Record<string, string>>(() => {
        const m: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            m[loc.code] =
                idx === 0 || loc.code === 'default'
                    ? item?.name ?? ''
                    : item?.translations?.find((t) => t.locale === loc.code && t.key === 'name')?.value ?? '';
        });
        return m;
    });
    const [descriptions, setDescriptions] = useState<Record<string, string>>(() => {
        const m: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            m[loc.code] =
                idx === 0 || loc.code === 'default'
                    ? item?.description ?? ''
                    : item?.translations?.find((t) => t.locale === loc.code && t.key === 'description')?.value ?? '';
        });
        return m;
    });

    // General Setup
    const [storeId, setStoreId] = useState(item?.store_id ? String(item.store_id) : stores[0]?.id ? String(stores[0].id) : '');
    const mainCategories = useMemo(() => categories.filter((c) => !c.parent_id || c.parent_id === 0), [categories]);
    const [categoryId, setCategoryId] = useState(item?.category_id ? String(item.category_id) : '');
    const [subCategoryId, setSubCategoryId] = useState(item?.sub_category_id ? String(item.sub_category_id) : '');
    const [storeCategoryId, setStoreCategoryId] = useState(item?.store_category_id ? String(item.store_category_id) : '');
    const [unitId, setUnitId] = useState(item?.unit_id ? String(item.unit_id) : units[0]?.id ? String(units[0].id) : '');
    const [brandId, setBrandId] = useState(item?.brand_id ? String(item.brand_id) : '');
    const [selectedAddonIds, setSelectedAddonIds] = useState<number[]>(() =>
        parseJsonArray<number>(item?.add_ons).map(Number),
    );
    const [veg, setVeg] = useState(Boolean(item?.veg ?? false));
    const [isHalal, setIsHalal] = useState(Boolean(item?.is_halal ?? false));
    const [organic, setOrganic] = useState(Boolean(item?.organic ?? false));
    const [cutlery, setCutlery] = useState(Boolean(item?.cutlery ?? false));
    const [availStart, setAvailStart] = useState(item?.available_time_starts ?? '08:00');
    const [availEnd, setAvailEnd] = useState(item?.available_time_ends ?? '22:00');

    // Pricing & Stock
    const [price, setPrice] = useState(item?.price !== undefined ? String(item.price) : '');
    const [discount, setDiscount] = useState(item?.discount !== undefined ? String(item.discount) : '0');
    const [discountType, setDiscountType] = useState<'percent' | 'amount'>(item?.discount_type ?? 'percent');
    const [stock, setStock] = useState(item?.stock !== undefined ? String(item.stock) : '100');
    const [maxCartQty, setMaxCartQty] = useState(item?.maximum_cart_quantity ? String(item.maximum_cart_quantity) : '');
    const [selectedTaxIds, setSelectedTaxIds] = useState<number[]>(item?.tax_ids ?? []);

    // Food Variations
    const [foodOptions, setFoodOptions] = useState<FoodOptionGroup[]>(() =>
        parseJsonArray<FoodOptionGroup>(item?.food_variations).map((g) => ({
            ...g,
            required: Boolean(g.required),
            values: Array.isArray(g.values) ? g.values : [],
        })),
    );

    // Non-Food Attribute Matrix
    const [attrSelections, setAttrSelections] = useState<AttributeOptionChoice[]>(() => {
        const parsedChoiceOptions = parseJsonArray<{ name: string; title: string; options: string[] }>(item?.choice_options);
        const attrIds = parseJsonArray<number>(item?.attributes).map(Number);
        return attrIds.map((id, idx) => {
            const attrObj = attributes.find((a) => a.id === id);
            const co = parsedChoiceOptions[idx];
            return {
                attributeId: id,
                attributeName: attrObj?.name ?? co?.title ?? `Attr #${id}`,
                valuesText: co?.options ? co.options.join(', ') : '',
            };
        });
    });
    const [matrixRows, setMatrixRows] = useState<MatrixVariationRow[]>(() =>
        parseJsonArray<MatrixVariationRow>(item?.variations),
    );
    const [generatingMatrix, setGeneratingMatrix] = useState(false);

    // Nutrition, Allergy, Tags
    const [nutritions, setNutritions] = useState<string[]>(() => parseStringChips(item?.nutritions, 'nutrition'));
    const [nutritionDraft, setNutritionDraft] = useState('');
    const [allergies, setAllergies] = useState<string[]>(() => parseStringChips(item?.allergies, 'allergy'));
    const [allergyDraft, setAllergyDraft] = useState('');
    const [tags, setTags] = useState<string[]>(() => parseStringChips(item?.tags, 'tag'));
    const [tagDraft, setTagDraft] = useState('');

    // Media & SEO
    const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
    const [galleryFiles, setGalleryFiles] = useState<File[]>([]);
    const [videoLink, setVideoLink] = useState(item?.video_link ?? '');
    const [metaTitle, setMetaTitle] = useState(item?.meta_title ?? '');
    const [metaDescription, setMetaDescription] = useState(item?.meta_description ?? '');
    const [metaImageFile, setMetaImageFile] = useState<File | null>(null);

    // AI Product Auto-Fill States
    const [aiBusy, setAiBusy] = useState<string | null>(null);
    const [titleSuggestions, setTitleSuggestions] = useState<string[]>([]);
    const [aiKeywords, setAiKeywords] = useState('');

    const subCategories = useMemo(
        () => categories.filter((c) => categoryId && String(c.parent_id) === categoryId),
        [categories, categoryId],
    );
    const filteredStoreCategories = useMemo(
        () => storeCategories.filter((sc) => !storeId || String(sc.store_id) === storeId),
        [storeCategories, storeId],
    );
    const filteredAddons = useMemo(
        () => addons.filter((a) => !storeId || String(a.store_id) === storeId),
        [addons, storeId],
    );

    const primaryCode = locales[0]?.code ?? 'default';
    const currentName = names[activeLocale] || names[primaryCode] || '';
    const currentDescription = descriptions[activeLocale] || descriptions[primaryCode] || '';

    // AI Auto-Fill Handlers
    const runAiTitle = async () => {
        if (!currentName.trim()) {
            toast.warning('Product name needed', 'Type a rough product name first so AI can refine the title.');
            return;
        }
        setAiBusy('title');
        try {
            const { data } = await axios.get<{ data?: { title?: string } }>('/admin/product/title-auto-fill', {
                params: {
                    name: currentName,
                    langCode: activeLocale === 'default' ? 'en' : activeLocale,
                    module_type: activeModule?.module_type,
                },
            });
            if (data?.data?.title) {
                setNames((prev) => ({ ...prev, [activeLocale]: data.data!.title! }));
                toast.success('AI Title Generated');
            }
        } catch (err) {
            toast.error('AI Title Failed', extractAxiosError(err, 'Unable to auto-fill title.'));
        } finally {
            setAiBusy(null);
        }
    };

    const runAiTitleSuggestions = async () => {
        const kw = aiKeywords.trim() || currentName.trim();
        if (!kw) {
            toast.warning('Keywords required', 'Enter keywords or a product name for title suggestions.');
            return;
        }
        setAiBusy('suggestions');
        try {
            const { data } = await axios.post<{ data?: { titles?: string[] } | string[] }>(
                '/admin/product/generate-title-suggestions',
                { keywords: kw },
            );
            const list = Array.isArray(data?.data) ? data.data : data?.data?.titles ?? [];
            setTitleSuggestions(list);
            toast.success('Title Suggestions Ready', `${list.length} ideas generated.`);
        } catch (err) {
            toast.error('AI Suggestions Failed', extractAxiosError(err, 'Unable to generate title suggestions.'));
        } finally {
            setAiBusy(null);
        }
    };

    const runAiDescription = async () => {
        if (!currentName.trim()) {
            toast.warning('Product name needed', 'Enter a product name first.');
            return;
        }
        setAiBusy('description');
        try {
            const { data } = await axios.get<{ data?: { description?: string } }>('/admin/product/description-auto-fill', {
                params: {
                    name: currentName,
                    langCode: activeLocale === 'default' ? 'en' : activeLocale,
                    module_type: activeModule?.module_type,
                },
            });
            if (data?.data?.description) {
                setDescriptions((prev) => ({ ...prev, [activeLocale]: data.data!.description! }));
                toast.success('AI Description Generated');
            }
        } catch (err) {
            toast.error('AI Description Failed', extractAxiosError(err, 'Unable to auto-fill description.'));
        } finally {
            setAiBusy(null);
        }
    };

    const runAiGeneralSetup = async () => {
        if (!currentName.trim() || !currentDescription.trim()) {
            toast.warning('Name & description needed', 'Provide both name and description before General Setup auto-fill.');
            return;
        }
        setAiBusy('general');
        try {
            const { data } = await axios.get<{
                data?: {
                    category_id?: number;
                    sub_category_id?: number;
                    unit_id?: number;
                    nutrition?: string[];
                    allergy?: string[];
                    search_tags?: string[];
                    product_type?: string;
                };
            }>('/admin/product/general-setup-auto-fill', {
                params: {
                    name: currentName,
                    description: currentDescription,
                    store_id: storeId || undefined,
                    module_type: activeModule?.module_type,
                    module_id: activeModule?.id,
                },
            });
            const d = data?.data;
            if (d) {
                if (d.category_id) setCategoryId(String(d.category_id));
                if (d.sub_category_id) setSubCategoryId(String(d.sub_category_id));
                if (d.unit_id) setUnitId(String(d.unit_id));
                if (Array.isArray(d.nutrition) && d.nutrition.length > 0) setNutritions(d.nutrition);
                if (Array.isArray(d.allergy) && d.allergy.length > 0) setAllergies(d.allergy);
                if (Array.isArray(d.search_tags) && d.search_tags.length > 0) setTags(d.search_tags);
                if (d.product_type === 'veg') setVeg(true);
                if (d.product_type === 'non_veg') setVeg(false);
                toast.success('AI General Setup Applied');
            }
        } catch (err) {
            toast.error('AI General Setup Failed', extractAxiosError(err, 'Unable to auto-fill general setup.'));
        } finally {
            setAiBusy(null);
        }
    };

    const runAiPriceOthers = async () => {
        if (!currentName.trim()) {
            toast.warning('Product name needed', 'Provide a product name first.');
            return;
        }
        setAiBusy('price');
        try {
            const { data } = await axios.get<{
                data?: { unit_price?: number; minimum_order_quantity?: number; discount_amount?: number };
            }>('/admin/product/price-others-auto-fill', {
                params: { name: currentName, description: currentDescription || undefined },
            });
            const d = data?.data;
            if (d) {
                if (d.unit_price !== undefined) setPrice(String(d.unit_price));
                if (d.discount_amount !== undefined) setDiscount(String(d.discount_amount));
                if (d.minimum_order_quantity !== undefined) setMaxCartQty(String(d.minimum_order_quantity));
                toast.success('AI Pricing Applied');
            }
        } catch (err) {
            toast.error('AI Price Auto-Fill Failed', extractAxiosError(err, 'Unable to auto-fill pricing.'));
        } finally {
            setAiBusy(null);
        }
    };

    const runAiSeo = async () => {
        if (!currentName.trim()) {
            toast.warning('Product name needed', 'Provide a product name first.');
            return;
        }
        setAiBusy('seo');
        try {
            const { data } = await axios.get<{ data?: { meta_title?: string; meta_description?: string } }>(
                '/admin/product/seo-section-auto-fill',
                { params: { name: currentName, description: currentDescription || undefined } },
            );
            if (data?.data?.meta_title) setMetaTitle(data.data.meta_title);
            if (data?.data?.meta_description) setMetaDescription(data.data.meta_description);
            toast.success('AI SEO Metadata Applied');
        } catch (err) {
            toast.error('AI SEO Failed', extractAxiosError(err, 'Unable to auto-fill SEO metadata.'));
        } finally {
            setAiBusy(null);
        }
    };

    const runAiImageAnalyze = async (file: File) => {
        setThumbnailFile(file);
        const fd = new FormData();
        fd.append('image', file);
        fd.append('requestType', 'image');
        setAiBusy('image');
        try {
            const { data } = await axios.post<{ data?: { title?: string } }>('/admin/product/analyze-image-auto-fill', fd);
            if (data?.data?.title) {
                setNames((prev) => ({ ...prev, [activeLocale]: data.data!.title! }));
                toast.success('Image Analyzed', `Detected product title: ${data.data.title}`);
            }
        } catch (err) {
            toast.error('Image Analysis Failed', extractAxiosError(err, 'Unable to analyze product image.'));
        } finally {
            setAiBusy(null);
        }
    };

    const runAiVariations = async () => {
        if (!currentName.trim() || !currentDescription.trim()) {
            toast.warning('Name & description needed', 'Provide item name and description so AI can generate variations.');
            return;
        }
        setAiBusy('variations');
        try {
            const url = isFood ? '/admin/product/variation-setup-auto-fill' : '/admin/product/generate-other-variation-data';
            const { data } = await axios.get<{ data?: unknown }>(url, {
                params: {
                    name: currentName,
                    description: currentDescription,
                    module_type: activeModule?.module_type,
                },
            });
            if (isFood && Array.isArray(data?.data)) {
                setFoodOptions(data.data as FoodOptionGroup[]);
                toast.success('AI Food Option Groups Generated');
            } else if (!isFood && data?.data && typeof data.data === 'object') {
                const payload = data.data as { variations?: MatrixVariationRow[] };
                if (Array.isArray(payload.variations)) {
                    setMatrixRows(payload.variations);
                }
                toast.success('AI Variations Generated');
            }
        } catch (err) {
            toast.error('AI Variations Failed', extractAxiosError(err, 'Unable to generate variations.'));
        } finally {
            setAiBusy(null);
        }
    };

    // Cartesian Variation Matrix Generator calling /admin/item/variant-combination
    const toggleAttribute = (attr: { id: number; name: string }) => {
        setAttrSelections((prev) => {
            const exists = prev.some((a) => a.attributeId === attr.id);
            if (exists) return prev.filter((a) => a.attributeId !== attr.id);
            return [...prev, { attributeId: attr.id, attributeName: attr.name, valuesText: '' }];
        });
    };

    const generateCartesianMatrix = async () => {
        const activeAttrs = attrSelections.filter((a) =>
            a.valuesText
                .split(',')
                .map((s) => s.trim())
                .some(Boolean),
        );
        if (activeAttrs.length === 0) {
            toast.warning('Attribute options required', 'Select at least one attribute and enter comma-separated values.');
            return;
        }

        const payload: Record<string, unknown> = {
            price: Number(price || 0),
            name: currentName || 'Product',
            stock: caps?.stock ? 'true' : 'false',
            choice_no: activeAttrs.map((a) => a.attributeId),
        };
        activeAttrs.forEach((a) => {
            payload[`choice_options_${a.attributeId}`] = [
                a.valuesText
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .join(','),
            ];
        });
        matrixRows.forEach((row) => {
            payload[`price_${row.type}`] = row.price;
            payload[`stock_${row.type}`] = row.stock;
        });

        setGeneratingMatrix(true);
        try {
            const { data } = await axios.post<{
                combinations?: string[][];
                rows?: Array<{ type: string; price: number | string; stock: number | string }>;
            }>('/admin/item/variant-combination', payload);
            let nextRows: MatrixVariationRow[] = [];
            if (Array.isArray(data?.rows) && data.rows.length > 0) {
                nextRows = data.rows.map((r) => ({
                    type: r.type,
                    price: r.price ?? (price || '0'),
                    stock: r.stock ?? '10',
                }));
            } else {
                const combos = data?.combinations ?? [];
                nextRows = combos
                    .map((combo) => combo.map((part) => part.replace(/\s+/g, '')).join('-'))
                    .filter(Boolean)
                    .map((typeKey) => {
                        const existing = matrixRows.find((r) => r.type === typeKey);
                        return {
                            type: typeKey,
                            price: existing ? existing.price : price || '0',
                            stock: existing ? existing.stock : '10',
                        };
                    });
            }
            setMatrixRows(nextRows);
            toast.success('Variation Matrix Generated', `${nextRows.length} SKU combinations built.`);
        } catch (err) {
            toast.error('Matrix Generation Failed', extractAxiosError(err, 'Unable to generate variant combinations.'));
        } finally {
            setGeneratingMatrix(false);
        }
    };

    const addFoodGroup = () => {
        setFoodOptions((prev) => [
            ...prev,
            { name: '', type: 'single', min: 1, max: 1, required: false, values: [{ label: '', optionPrice: '0' }] },
        ]);
    };

    const addChip = (value: string, list: string[], setList: (v: string[]) => void, clear: () => void) => {
        const clean = value.trim();
        if (!clean) return;
        if (!list.includes(clean)) setList([...list, clean]);
        clear();
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const defaultName = (names[primaryCode] ?? '').trim();
        if (!defaultName) {
            toast.error('Item name required', 'Enter the product name in the default language tab.');
            return;
        }
        if (!storeId || !categoryId || !price) {
            toast.error('Required fields missing', 'Store, Category, and Unit Price are required.');
            return;
        }

        const fd = new FormData();
        fd.append('name', defaultName);
        fd.append('description', currentDescription);
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append(`name_translations[${loc.code}]`, names[loc.code] ?? (loc.code === primaryCode ? defaultName : ''));
            fd.append(`description_translations[${loc.code}]`, descriptions[loc.code] ?? (loc.code === primaryCode ? currentDescription : ''));
        });
        fd.append('store_id', storeId);
        fd.append('category_id', categoryId);
        if (subCategoryId) fd.append('sub_category_id', subCategoryId);
        if (storeCategoryId) fd.append('store_category_id', storeCategoryId);
        if (unitId) fd.append('unit_id', unitId);
        if (brandId) fd.append('brand_id', brandId);
        fd.append('price', price);
        fd.append('discount', discount || '0');
        fd.append('discount_type', discountType);
        fd.append('current_stock', stock || '0');
        if (maxCartQty) fd.append('maximum_cart_quantity', maxCartQty);
        fd.append('veg', veg ? '1' : '0');
        fd.append('is_halal', isHalal ? '1' : '0');
        fd.append('organic', organic ? '1' : '0');
        fd.append('cutlery', cutlery ? '1' : '0');
        if (caps?.item_available_time) {
            fd.append('available_time_starts', availStart);
            fd.append('available_time_ends', availEnd);
        }
        selectedAddonIds.forEach((id) => fd.append('addon_ids[]', String(id)));
        selectedTaxIds.forEach((id) => fd.append('tax_ids[]', String(id)));
        nutritions.forEach((n) => fd.append('nutritions[]', n));
        allergies.forEach((a) => fd.append('allergies[]', a));
        fd.append('tags', tags.join(','));

        if (isFood) {
            foodOptions.forEach((grp, gIdx) => {
                fd.append(`options[${gIdx}][name]`, grp.name);
                fd.append(`options[${gIdx}][type]`, grp.type);
                fd.append(`options[${gIdx}][min]`, String(grp.min || 1));
                fd.append(`options[${gIdx}][max]`, String(grp.max || 1));
                if (grp.required) fd.append(`options[${gIdx}][required]`, 'on');
                grp.values.forEach((val, vIdx) => {
                    fd.append(`options[${gIdx}][values][${vIdx}][label]`, val.label);
                    fd.append(`options[${gIdx}][values][${vIdx}][optionPrice]`, String(val.optionPrice || 0));
                });
            });
        } else {
            attrSelections.forEach((attr) => {
                fd.append('attribute_id[]', String(attr.attributeId));
                fd.append('choice_no[]', String(attr.attributeId));
                fd.append('choice[]', attr.attributeName);
                fd.append(`choice_options_${attr.attributeId}[]`, attr.valuesText);
            });
            matrixRows.forEach((row) => {
                fd.append(`price_${row.type}`, String(row.price));
                fd.append(`stock_${row.type}`, String(row.stock));
            });
        }

        if (thumbnailFile) fd.append('image', thumbnailFile);
        galleryFiles.forEach((f) => fd.append('item_images[]', f));
        if (videoLink) {
            fd.append('video_upload_type', 'link');
            fd.append('video_link', videoLink);
        }
        if (metaTitle) fd.append('meta_title', metaTitle);
        if (metaDescription) fd.append('meta_description', metaDescription);
        if (metaImageFile) fd.append('meta_image', metaImageFile);
        if (tempProduct && item?.id) fd.append('temp_product', '1');
        if (galleryClone && item?.id) {
            fd.append('item_id', String(item.id));
            fd.append('product_gellary', '1');
        }

        setSaving(true);
        try {
            const endpoint = isEdit && item ? `/admin/item/update/${item.id}` : '/admin/item/store';
            await axios.post(endpoint, fd);
            toast.success(isEdit ? 'Item updated' : 'Item created', `${defaultName} saved successfully.`);
            router.visit('/admin/item/list');
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Please review the highlighted fields and try again.'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className="space-y-5">
            {/* AI Product Auto-Fill Toolbar */}
            {aiEnabled && (
                <div className="rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 via-white to-sky-50 p-4 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
                                <Sparkles className="h-4 w-4" />
                            </div>
                            <div>
                                <h2 className="text-sm font-semibold text-slate-900">AI Product Auto-Fill Studio</h2>
                                <p className="text-xs text-slate-600">
                                    Generate titles, descriptions, categories, pricing, variations, and SEO metadata in one click.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                disabled={aiBusy !== null}
                                onClick={runAiTitle}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                            >
                                {aiBusy === 'title' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                                Title
                            </button>
                            <button
                                type="button"
                                disabled={aiBusy !== null}
                                onClick={runAiDescription}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                            >
                                {aiBusy === 'description' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                                Description
                            </button>
                            <button
                                type="button"
                                disabled={aiBusy !== null}
                                onClick={runAiGeneralSetup}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                            >
                                {aiBusy === 'general' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                                General Setup
                            </button>
                            <button
                                type="button"
                                disabled={aiBusy !== null}
                                onClick={runAiPriceOthers}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                            >
                                {aiBusy === 'price' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                                Price
                            </button>
                            <button
                                type="button"
                                disabled={aiBusy !== null}
                                onClick={runAiVariations}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                            >
                                {aiBusy === 'variations' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                                Variations
                            </button>
                            <button
                                type="button"
                                disabled={aiBusy !== null}
                                onClick={runAiSeo}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                            >
                                {aiBusy === 'seo' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                                SEO
                            </button>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-teal-100">
                        <input
                            type="text"
                            value={aiKeywords}
                            onChange={(e) => setAiKeywords(e.target.value)}
                            placeholder="Keywords for AI title suggestions (e.g. organic matcha green tea 250g)"
                            className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                        <button
                            type="button"
                            disabled={aiBusy !== null}
                            onClick={runAiTitleSuggestions}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                            {aiBusy === 'suggestions' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                            Suggest Titles
                        </button>
                        <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                            {aiBusy === 'image' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                            Analyze Image
                            <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) void runAiImageAnalyze(file);
                                }}
                            />
                        </label>
                    </div>

                    {titleSuggestions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[11px] font-medium text-slate-500">Click to apply:</span>
                            {titleSuggestions.map((s) => (
                                <button
                                    key={s}
                                    type="button"
                                    onClick={() => setNames((prev) => ({ ...prev, [activeLocale]: s }))}
                                    className="rounded-full border border-teal-200 bg-white px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-50"
                                >
                                    {s}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Name & Description (Multi-Lang) */}
            <FormSection title="Product Name & Description" columns={1}>
                <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                    {(locale) => (
                        <div className="space-y-4">
                            <FormField
                                name={`item_name_${locale.code}`}
                                label={`Item Name (${locale.label})`}
                                required={locale.code === primaryCode}
                            >
                                <input
                                    id={`item_name_${locale.code}`}
                                    type="text"
                                    value={names[locale.code] ?? ''}
                                    onChange={(e) => setNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                    placeholder="e.g. Organic Chicken Breast 500g"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>

                            <FormField name={`item_desc_${locale.code}`} label={`Short Description (${locale.label})`}>
                                <textarea
                                    id={`item_desc_${locale.code}`}
                                    rows={3}
                                    value={descriptions[locale.code] ?? ''}
                                    onChange={(e) => setDescriptions((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                    placeholder="Detailed description of ingredients, sourcing, or preparation..."
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                        </div>
                    )}
                </MultiLangTabs>
            </FormSection>

            {/* General Setup */}
            <FormSection title="General Setup & Categorization" columns={3}>
                <FormField name="store_id" label="Store / Merchant" required>
                    <select
                        id="store_id"
                        value={storeId}
                        onChange={(e) => {
                            setStoreId(e.target.value);
                            setStoreCategoryId('');
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                        <option value="">Select store...</option>
                        {stores.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                            </option>
                        ))}
                    </select>
                </FormField>

                <FormField name="category_id" label="Main Category" required>
                    <select
                        id="category_id"
                        value={categoryId}
                        onChange={(e) => {
                            setCategoryId(e.target.value);
                            setSubCategoryId('');
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                        <option value="">Select category...</option>
                        {mainCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                </FormField>

                <FormField name="sub_category_id" label="Sub-Category">
                    <select
                        id="sub_category_id"
                        value={subCategoryId}
                        onChange={(e) => setSubCategoryId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                        <option value="">None</option>
                        {subCategories.map((sc) => (
                            <option key={sc.id} value={sc.id}>
                                {sc.name}
                            </option>
                        ))}
                    </select>
                </FormField>

                {filteredStoreCategories.length > 0 && (
                    <FormField name="store_category_id" label="Store Category">
                        <select
                            id="store_category_id"
                            value={storeCategoryId}
                            onChange={(e) => setStoreCategoryId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">None</option>
                            {filteredStoreCategories.map((sc) => (
                                <option key={sc.id} value={sc.id}>
                                    {sc.name}
                                </option>
                            ))}
                        </select>
                    </FormField>
                )}

                {(caps?.unit ?? true) && (
                    <FormField name="unit_id" label="Unit">
                        <select
                            id="unit_id"
                            value={unitId}
                            onChange={(e) => setUnitId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select unit...</option>
                            {units.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.unit}
                                </option>
                            ))}
                        </select>
                    </FormField>
                )}

                {caps?.brand && (
                    <FormField name="brand_id" label="Brand">
                        <select
                            id="brand_id"
                            value={brandId}
                            onChange={(e) => setBrandId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">No Brand</option>
                            {brands.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.name}
                                </option>
                            ))}
                        </select>
                    </FormField>
                )}

                {caps?.item_available_time && (
                    <>
                        <FormField name="avail_start" label="Available From">
                            <input
                                id="avail_start"
                                type="time"
                                value={availStart}
                                onChange={(e) => setAvailStart(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>
                        <FormField name="avail_end" label="Available Until">
                            <input
                                id="avail_end"
                                type="time"
                                value={availEnd}
                                onChange={(e) => setAvailEnd(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>
                    </>
                )}

                {caps?.add_on && filteredAddons.length > 0 && (
                    <FormField name="addons" label="Food Addons" className="md:col-span-3">
                        <div className="flex flex-wrap gap-2">
                            {filteredAddons.map((addon) => {
                                const active = selectedAddonIds.includes(addon.id);
                                return (
                                    <button
                                        key={addon.id}
                                        type="button"
                                        onClick={() =>
                                            setSelectedAddonIds((prev) =>
                                                active ? prev.filter((x) => x !== addon.id) : [...prev, addon.id],
                                            )
                                        }
                                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                                            active
                                                ? 'border-teal-700 bg-teal-50 text-teal-800'
                                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        {addon.name} (+S${Number(addon.price).toFixed(2)})
                                    </button>
                                );
                            })}
                        </div>
                    </FormField>
                )}

                <div className="md:col-span-3 flex flex-wrap items-center gap-5 pt-1">
                    {caps?.veg_non_veg && (
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input type="checkbox" checked={veg} onChange={(e) => setVeg(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-teal-700" />
                            Vegetarian
                        </label>
                    )}
                    {caps?.halal && (
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input type="checkbox" checked={isHalal} onChange={(e) => setIsHalal(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-teal-700" />
                            Halal Certified
                        </label>
                    )}
                    {caps?.organic && (
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input type="checkbox" checked={organic} onChange={(e) => setOrganic(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-teal-700" />
                            Organic
                        </label>
                    )}
                    {caps?.cutlery && (
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input type="checkbox" checked={cutlery} onChange={(e) => setCutlery(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-teal-700" />
                            Include Cutlery Option
                        </label>
                    )}
                </div>
            </FormSection>

            {/* Pricing & Stock */}
            <FormSection title="Pricing, Discount & Stock" columns={3}>
                <FormField name="price" label="Unit Price (SGD)" required>
                    <input
                        id="price"
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                </FormField>

                <FormField name="discount_type" label="Discount Type">
                    <select
                        id="discount_type"
                        value={discountType}
                        onChange={(e) => setDiscountType(e.target.value as 'percent' | 'amount')}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                        <option value="percent">Percent (%)</option>
                        <option value="amount">Fixed Amount (SGD)</option>
                    </select>
                </FormField>

                <FormField name="discount" label="Discount Value">
                    <input
                        id="discount"
                        type="number"
                        step="0.01"
                        min="0"
                        value={discount}
                        onChange={(e) => setDiscount(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                </FormField>

                {(caps?.stock ?? true) && (
                    <FormField name="stock" label="Total Stock">
                        <input
                            id="stock"
                            type="number"
                            min="0"
                            value={stock}
                            onChange={(e) => setStock(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>
                )}

                <FormField name="max_cart" label="Maximum Cart Quantity">
                    <input
                        id="max_cart"
                        type="number"
                        min="1"
                        value={maxCartQty}
                        onChange={(e) => setMaxCartQty(e.target.value)}
                        placeholder="Unlimited"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                </FormField>

                {productWiseTax && taxVats.length > 0 && (
                    <FormField name="tax_ids" label="Product-Wise GST / Tax">
                        <select
                            id="tax_ids"
                            multiple
                            value={selectedTaxIds.map(String)}
                            onChange={(e) =>
                                setSelectedTaxIds(Array.from(e.target.selectedOptions, (o) => Number(o.value)))
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[76px]"
                        >
                            {taxVats.map((tv) => (
                                <option key={tv.id} value={tv.id}>
                                    {tv.name} ({tv.tax_rate}%)
                                </option>
                            ))}
                        </select>
                    </FormField>
                )}
            </FormSection>

            {/* Food Option Groups vs Non-Food Cartesian Variation Matrix */}
            {isFood ? (
                <FormSection
                    title="Food Option Groups"
                    description="Configure single or multi-select modifier groups (e.g. Spice Level, Noodle Type, Portion Size)."
                    columns={1}
                >
                    <div className="space-y-4">
                        {foodOptions.map((grp, gIdx) => (
                            <div key={gIdx} className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                                        <input
                                            type="checkbox"
                                            checked={grp.required}
                                            onChange={(e) => {
                                                const next = [...foodOptions];
                                                next[gIdx] = { ...grp, required: e.target.checked };
                                                setFoodOptions(next);
                                            }}
                                        />
                                        Required Selection
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setFoodOptions((prev) => prev.filter((_, i) => i !== gIdx))}
                                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        Remove Group
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                                    <input
                                        type="text"
                                        placeholder="Group Name (e.g. Spice Level)"
                                        value={grp.name}
                                        onChange={(e) => {
                                            const next = [...foodOptions];
                                            next[gIdx] = { ...grp, name: e.target.value };
                                            setFoodOptions(next);
                                        }}
                                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                    />
                                    <select
                                        value={grp.type}
                                        onChange={(e) => {
                                            const next = [...foodOptions];
                                            next[gIdx] = { ...grp, type: e.target.value as 'single' | 'multi' };
                                            setFoodOptions(next);
                                        }}
                                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                    >
                                        <option value="single">Single Choice</option>
                                        <option value="multi">Multiple Choice</option>
                                    </select>
                                    <input
                                        type="number"
                                        min="1"
                                        disabled={grp.type === 'single'}
                                        placeholder="Min"
                                        value={grp.min}
                                        onChange={(e) => {
                                            const next = [...foodOptions];
                                            next[gIdx] = { ...grp, min: e.target.value };
                                            setFoodOptions(next);
                                        }}
                                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                                    />
                                    <input
                                        type="number"
                                        min="1"
                                        disabled={grp.type === 'single'}
                                        placeholder="Max"
                                        value={grp.max}
                                        onChange={(e) => {
                                            const next = [...foodOptions];
                                            next[gIdx] = { ...grp, max: e.target.value };
                                            setFoodOptions(next);
                                        }}
                                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                                    />
                                </div>

                                <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                                    {grp.values.map((val, vIdx) => (
                                        <div key={vIdx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center">
                                            <input
                                                type="text"
                                                placeholder="Option label (e.g. Extra Spicy)"
                                                value={val.label}
                                                onChange={(e) => {
                                                    const next = [...foodOptions];
                                                    const vals = [...grp.values];
                                                    vals[vIdx] = { ...val, label: e.target.value };
                                                    next[gIdx] = { ...grp, values: vals };
                                                    setFoodOptions(next);
                                                }}
                                                className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                                            />
                                            <input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                placeholder="+ Price"
                                                value={val.optionPrice}
                                                onChange={(e) => {
                                                    const next = [...foodOptions];
                                                    const vals = [...grp.values];
                                                    vals[vIdx] = { ...val, optionPrice: e.target.value };
                                                    next[gIdx] = { ...grp, values: vals };
                                                    setFoodOptions(next);
                                                }}
                                                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const next = [...foodOptions];
                                                    next[gIdx] = {
                                                        ...grp,
                                                        values: grp.values.filter((_, i) => i !== vIdx),
                                                    };
                                                    setFoodOptions(next);
                                                }}
                                                className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50"
                                            >
                                                Remove
                                            </button>
                                        </div>
                                    ))}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const next = [...foodOptions];
                                            next[gIdx] = {
                                                ...grp,
                                                values: [...grp.values, { label: '', optionPrice: '0' }],
                                            };
                                            setFoodOptions(next);
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Add Option Value
                                    </button>
                                </div>
                            </div>
                        ))}
                        <button
                            type="button"
                            onClick={addFoodGroup}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add Food Option Group
                        </button>
                    </div>
                </FormSection>
            ) : (
                <FormSection
                    title="Attributes & Cartesian Variation Matrix"
                    description="Select attributes, enter comma-separated choices, and generate the variant price/stock matrix."
                    columns={1}
                >
                    <div className="space-y-4">
                        <div className="flex flex-wrap gap-2">
                            {attributes.map((attr) => {
                                const selected = attrSelections.some((a) => a.attributeId === attr.id);
                                return (
                                    <button
                                        key={attr.id}
                                        type="button"
                                        onClick={() => toggleAttribute(attr)}
                                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                                            selected
                                                ? 'border-teal-700 bg-teal-700 text-white'
                                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        {attr.name}
                                    </button>
                                );
                            })}
                        </div>

                        {attrSelections.map((sel, idx) => (
                            <div key={sel.attributeId} className="grid grid-cols-1 md:grid-cols-4 gap-2 items-center">
                                <span className="text-xs font-semibold text-slate-800">{sel.attributeName} Choices</span>
                                <input
                                    type="text"
                                    value={sel.valuesText}
                                    onChange={(e) => {
                                        const next = [...attrSelections];
                                        next[idx] = { ...sel, valuesText: e.target.value };
                                        setAttrSelections(next);
                                    }}
                                    placeholder="e.g. Small, Medium, Large"
                                    className="md:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                                />
                            </div>
                        ))}

                        <div>
                            <button
                                type="button"
                                disabled={generatingMatrix}
                                onClick={generateCartesianMatrix}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                                {generatingMatrix && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                Generate Cartesian Variations
                            </button>
                        </div>

                        {matrixRows.length > 0 && (
                            <div className="overflow-x-auto rounded-lg border border-slate-200">
                                <table className="min-w-full divide-y divide-slate-200 text-xs">
                                    <thead className="bg-slate-50">
                                        <tr>
                                            <th className="px-4 py-2.5 text-left font-semibold text-slate-600">Variant Combination</th>
                                            <th className="px-4 py-2.5 text-left font-semibold text-slate-600">Variant Price (SGD)</th>
                                            {(caps?.stock ?? true) && (
                                                <th className="px-4 py-2.5 text-left font-semibold text-slate-600">Stock</th>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 bg-white">
                                        {matrixRows.map((row, idx) => (
                                            <tr key={row.type}>
                                                <td className="px-4 py-2 font-semibold text-slate-900">{row.type}</td>
                                                <td className="px-4 py-2">
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        value={row.price}
                                                        onChange={(e) => {
                                                            const next = [...matrixRows];
                                                            next[idx] = { ...row, price: e.target.value };
                                                            setMatrixRows(next);
                                                        }}
                                                        className="w-32 rounded border border-slate-300 px-2.5 py-1 tabular-nums"
                                                    />
                                                </td>
                                                {(caps?.stock ?? true) && (
                                                    <td className="px-4 py-2">
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={row.stock}
                                                            onChange={(e) => {
                                                                const next = [...matrixRows];
                                                                next[idx] = { ...row, stock: e.target.value };
                                                                setMatrixRows(next);
                                                            }}
                                                            className="w-28 rounded border border-slate-300 px-2.5 py-1 tabular-nums"
                                                        />
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </FormSection>
            )}

            {/* Nutrition, Allergy & Tags */}
            <FormSection title="Nutrition, Allergens & Search Tags" columns={3}>
                {(caps?.nutrition ?? true) && (
                    <FormField name="nutrition_input" label="Nutrition Highlights">
                        <div className="space-y-2">
                            <div className="flex gap-1.5">
                                <input
                                    id="nutrition_input"
                                    type="text"
                                    value={nutritionDraft}
                                    onChange={(e) => setNutritionDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            addChip(nutritionDraft, nutritions, setNutritions, () => setNutritionDraft(''));
                                        }
                                    }}
                                    placeholder="e.g. High Protein"
                                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                                />
                                <button
                                    type="button"
                                    onClick={() => addChip(nutritionDraft, nutritions, setNutritions, () => setNutritionDraft(''))}
                                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50"
                                >
                                    Add
                                </button>
                            </div>
                            <div className="flex flex-wrap gap-1">
                                {nutritions.map((n) => (
                                    <span key={n} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                                        {n}
                                        <button type="button" onClick={() => setNutritions((p) => p.filter((x) => x !== n))}>×</button>
                                    </span>
                                ))}
                            </div>
                        </div>
                    </FormField>
                )}

                {(caps?.allergy ?? true) && (
                    <FormField name="allergy_input" label="Allergens">
                        <div className="space-y-2">
                            <div className="flex gap-1.5">
                                <input
                                    id="allergy_input"
                                    type="text"
                                    value={allergyDraft}
                                    onChange={(e) => setAllergyDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            addChip(allergyDraft, allergies, setAllergies, () => setAllergyDraft(''));
                                        }
                                    }}
                                    placeholder="e.g. Peanuts, Dairy"
                                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                                />
                                <button
                                    type="button"
                                    onClick={() => addChip(allergyDraft, allergies, setAllergies, () => setAllergyDraft(''))}
                                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50"
                                >
                                    Add
                                </button>
                            </div>
                            <div className="flex flex-wrap gap-1">
                                {allergies.map((a) => (
                                    <span key={a} className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                                        {a}
                                        <button type="button" onClick={() => setAllergies((p) => p.filter((x) => x !== a))}>×</button>
                                    </span>
                                ))}
                            </div>
                        </div>
                    </FormField>
                )}

                <FormField name="tag_input" label="Search Tags">
                    <div className="space-y-2">
                        <div className="flex gap-1.5">
                            <input
                                id="tag_input"
                                type="text"
                                value={tagDraft}
                                onChange={(e) => setTagDraft(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        addChip(tagDraft, tags, setTags, () => setTagDraft(''));
                                    }
                                }}
                                placeholder="e.g. fresh, bestseller"
                                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                            />
                            <button
                                type="button"
                                onClick={() => addChip(tagDraft, tags, setTags, () => setTagDraft(''))}
                                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50"
                            >
                                Add
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                            {tags.map((t) => (
                                <span key={t} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                                    <Tag className="h-2.5 w-2.5" />
                                    {t}
                                    <button type="button" onClick={() => setTags((p) => p.filter((x) => x !== t))}>×</button>
                                </span>
                            ))}
                        </div>
                    </div>
                </FormField>
            </FormSection>

            {/* Media & SEO */}
            <FormSection title="Media & SEO Metadata" columns={2}>
                <FormField name="image" label="Primary Thumbnail">
                    <input
                        id="image"
                        type="file"
                        accept="image/*"
                        onChange={(e) => setThumbnailFile(e.target.files?.[0] ?? null)}
                        className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
                    />
                </FormField>

                <FormField name="item_images" label="Gallery Images (Multiple)">
                    <input
                        id="item_images"
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => setGalleryFiles(Array.from(e.target.files ?? []))}
                        className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
                    />
                </FormField>

                <FormField name="video_link" label="Product Video URL (Optional)">
                    <input
                        id="video_link"
                        type="url"
                        value={videoLink}
                        onChange={(e) => setVideoLink(e.target.value)}
                        placeholder="https://..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                </FormField>

                <FormField name="meta_image" label="SEO OG Image">
                    <input
                        id="meta_image"
                        type="file"
                        accept="image/*"
                        onChange={(e) => setMetaImageFile(e.target.files?.[0] ?? null)}
                        className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
                    />
                </FormField>

                <FormField name="meta_title" label="SEO Meta Title">
                    <input
                        id="meta_title"
                        type="text"
                        value={metaTitle}
                        onChange={(e) => setMetaTitle(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                </FormField>

                <FormField name="meta_description" label="SEO Meta Description">
                    <input
                        id="meta_description"
                        type="text"
                        value={metaDescription}
                        onChange={(e) => setMetaDescription(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                </FormField>
            </FormSection>

            <div className="flex items-center justify-end gap-3 pt-2">
                <Link
                    href="/admin/item/list"
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    Cancel
                </Link>
                <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    {saving ? 'Saving...' : tempProduct ? 'Save & Approve Item' : isEdit ? 'Update Item' : 'Publish Item'}
                </button>
            </div>
        </form>
    );
}

export default function Form(props: ItemFormProps) {
    const isEdit = Boolean(props.item?.id) && !props.galleryClone;
    return (
        <AdminShell
            title={props.tempProduct ? `Edit & Approve Request: ${props.item?.name ?? ''}` : isEdit ? `Edit Item: ${props.item?.name ?? ''}` : 'Add New Item'}
            subtitle="Configure product details, AI Auto-Fill metadata, food options or variant matrix, and SEO."
            actions={
                <Link
                    href="/admin/item/list"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Items
                </Link>
            }
        >
            <Head title={isEdit ? `Edit ${props.item?.name}` : 'Add New Item'} />
            <ItemFormContent {...props} />
        </AdminShell>
    );
}
