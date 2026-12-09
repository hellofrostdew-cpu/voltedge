# Cloudflare Pages Setup for Voltedge

## ✅ التحقق من المستودع
- تم التحقق من عدم وجود ملفات OpenNext (`open-next.config.ts`، `wrangler.jsonc`، `.opennext`)
- المشروع يستخدم `@cloudflare/next-on-pages@1.13.16` في `package.json`

## 📋 الخطوات المطلوبة (يجب تنفيذها يدوياً)

### 1. إنشاء مشروع Pages (إذا لم يكن موجوداً)
1. اذهب إلى: https://dash.cloudflare.com/pages
2. اضغط **Create a project** → **Connect to Git**
3. اختر مستودع `hellofrostdew-cpu/voltedge`
4. اختر الفرع `main` كـ **Branch**
5. اضغط **Begin setup**

### 2. تعديل إعدادات البناء
في صفحة إعدادات المشروع:
| الحقل | القيمة المطلوبة |
|-------|------------------|
| **Build command** | `npx @cloudflare/next-on-pages@1` |
| **Build output directory** | `.vercel/output/static` |
| **Deploy command** | *(اتركه فارغاً - احذف أي `npx wrangler deploy`)* |
| **Compatibility flags** | `nodejs_compat` |
| **Root directory** | `/` *(لا تغيره)* |

### 3. إضافة متغيرات البيئة
في قسم **Environment variables**:
| اسم المتغير | القيمة المقترحة |
|-------------|----------------|
| `NEXT_PUBLIC_SITE_URL` | `https://your-domain.pages.dev` (استبدل بعد النشر) |
| `NODE_VERSION` | `22` |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | مفتاح `service_role` السري — **لا يبدأ بـ `NEXT_PUBLIC_` أبداً** |
| `ADMIN_PASSWORD` | كلمة مرور طويلة وعشوائية (8 أحرف على الأقل) |
| `ADMIN_SESSION_SECRET` | قيمة عشوائية بطول 16 حرفاً على الأقل |

> **ملاحظة:** التطبيق يقرأ `SUPABASE_URL` و`SUPABASE_SERVICE_ROLE_KEY` فقط.
> لا تستخدم `NEXT_PUBLIC_SUPABASE_URL` أو `NEXT_PUBLIC_SUPABASE_ANON_KEY` — فهي غير مستخدمة،
> ووضع مفتاح `service_role` في متغير يبدأ بـ `NEXT_PUBLIC_` يعني تسريبه إلى المتصفح.
> بدون هذين المتغيرين سيعمل الموقع على بيانات fallback ولن يعمل أي حفظ من لوحة الأدمن.

### 4. حفظ وإعادة النشر
- اضغط **Save** بعد كل تغيير
- ثم اضغط **Retry build** أو **Deploy**

## ⚠️ ملاحظات هامة
- لا تغير **Root directory** من `/` إلى أي قيمة أخرى
- تأكد من أن `Build output directory` هو بالضبط `.vercel/output/static` (المجلد الذي يحتوي على `static/`)
- إذا فشل البناء، انسخ أسطر الخطأ التي تبدأ بـ `[ERROR]` وأرسلها لي للمساعدة

## 📁 الملفات ذات الصلة
- `package.json` يحتوي على `@cloudflare/next-on-pages`
- `.vercel/output/static` يحتوي على مخرجات البناء
- `next.config.ts` يستخدم `globalNotFound: true` للتوافق مع Cloudflare Pages

---
*تم الإنشاء بواسطة Claude Code في 2026-12-02*
