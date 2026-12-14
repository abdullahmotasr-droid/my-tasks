# خطة فايربيز: بيانات التطبيق + API بمفتاح

## الحالة الحقيقية (اتفحصت النهاردة من المشروع `mataloub`)
- مشروع Firebase `mataloub` موجود (Spark، مفيش فاتورة).
- **Firestore مش متعمل لسه**: طلب قاعدة البيانات بيرجع 404.
- **الدخول المجهول (Anonymous) مقفول**: `ADMIN_ONLY_OPERATION`.
- **الإيميل/باسورد مقفول**: `PASSWORD_LOGIN_DISABLED`.
- الويب كلاينت (دخول جوجل لدرايف) شغال عادي ومالوش علاقة بفايربيز.

## الهدف
1. بيانات التطبيق (التاسكات، المواد، الفصول، الملفات، سجل الأيام) تبقى في Firestore بدل ملفات عامة على الموقع.
2. أيجنت (أنا أو أيجنت حد تاني) يقدر يقرا/يعدل بمفتاح، من غير ما يبقى فيه ملف عام.

## الشكل
```
users/{uid}/meta/app          { build, updatedAt }
users/{uid}/items/{itemId}    { title, course, due, end, place, note, kind, priority, done, src, updatedAt }
users/{uid}/subjects/{sid}    { title, order, updatedAt }
users/{uid}/days/{yyyy-mm-dd} { done: [ids], at }
```
- `uid` = هوية Firebase للمالك (جهازه).
- قواعد الأمان: كل مستخدم يشوف ويعدل `users/{uid}` بتاعه بس. مفيش قراية عامة خالص.

## مين بيدخل إزاي
- **التطبيق على تليفونه**: Firebase Auth (Anonymous) → بياخد ID token → REST على Firestore. مفيش SDK، نفس أسلوب الكود الحالي.
- **الأيجنت (أنا)**: **service account key** (JSON) بيتحفظ في الـvault، بيطلع منه OAuth token، والـAdmin بيتخطى القواعد فبيقدر يقرا/يكتب على مساحة المالك.
- **أيجنت حد تاني (زميله)**: المالك (أو أنا بمفتاح الخدمة) بيعمل له مستخدم Firebase مخصص، والقواعد بتديله مساحة لوحده (`shared/{agentId}`) مش بيانات المالك. يتوقف على إذن المالك لكل مساحة.

## المفتاح
- «API key» هنا = **مفتاح حساب خدمة** (Project settings → Service accounts → Generate new private key).
- المفتاح سر: بيتحفظ في الـvault، ومابيتكتبش في الشات ولا في الريبو.

## اللي محتاج خطوة منه في الكونسول (مرة واحدة)
1. Firestore → Create database (production mode).
2. Authentication → Sign-in method → Anonymous → Enable.
3. Project settings → Service accounts → Generate new private key (ينزّل ملف JSON).

## اللي بيتبني قبل كده (من غير ما يستنى)
- طبقة البيانات `fb-data.js` (REST: signInAnon / get / set / watch) متصلة بحالة التطبيق ورا فلاج، مقفولة افتراضيًا.
- `firestore.rules`.
- عقد الـAPI للأيجنت (قراية/كتابة/بحث) + سكربت بيختبر المفتاح أول ما يوصل.

## قاعدة الترحيل
- مفيش كتابة في Firestore قبل نسخة كاملة (`نسخة كاملة` الموجودة) ومطابقة أعداد.
- مفيش مسح لأي ملف عام ولا تغيير في المزامنة الحالية لحد ما المطابقة تخلص.
