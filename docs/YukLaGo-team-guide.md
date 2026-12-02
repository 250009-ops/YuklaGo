# YukLaGo v0.4.1: team guide / jamoa uchun qo‘llanma

Each screen is explained in English first and then in Uzbek (Latin).
Har bir ekran avval ingliz tilida, keyin o‘zbek tilida (lotin) tushuntiriladi.

---

## 0. What YukLaGo is / YukLaGo nima

**EN.** YukLaGo is a desktop helper for customs brokers. You give it the shipment's documents, and AI agents prepare a draft of the cargo customs declaration (GTD / BYuD). The draft includes HS codes, customs value and every payment. You check the flagged values, then file the declaration on ed1.customs.uz.

- **The app never signs.** Signing is always yours, with your own E-IMZO key.
- **Colors on fields tell you where a value came from:**
  - green: it comes from a rule or tariff table
  - amber: the AI read or estimated it, so check it
  - red: it blocks signing
  - gray-blue: you confirmed it yourself

**UZ.** YukLaGo — bojxona brokerlari uchun kompyuter dasturi. Siz yuk hujjatlarini berasiz, AI agentlar esa yuk bojxona deklaratsiyasi (BYuD / GTD) qoralamasini tayyorlaydi. Qoralamada TN VED kodlari, bojxona qiymati va barcha to‘lovlar bo‘ladi. Siz belgilangan qiymatlarni tekshirasiz, so‘ng deklaratsiyani ed1.customs.uz da topshirasiz.

- **Dastur hech qachon imzolamaydi.** Imzolash har doim sizning ishingiz, o‘z E-IMZO kalitingiz bilan.
- **Maydonlardagi ranglar qiymat qayerdan olinganini bildiradi:**
  - yashil: qoida yoki tarif jadvalidan olingan
  - sariq: AI o‘qigan yoki taxmin qilgan, shuning uchun tekshiring
  - qizil: imzolashga to‘sqinlik qiladi
  - kulrang-ko‘k: uni o‘zingiz tasdiqlagansiz

---

## 1. Left menu / Chap menyu

**EN.** The narrow bar on the left is always visible. It has:
- **Cases:** your list of shipments
- **Tariff library:** the TN VED duty table you import from a CSV file
- **Exports:** files you have saved and past agent runs
- **Clients:** your importers and exporters
- **Settings** (at the bottom): payment rules, language, AI and your broker profile

A number appears next to an item only when there is something in it. The `»` button at the bottom widens the menu so you can see the labels. Press **Ctrl+K** anywhere to jump to a case, a box number (for example "33") or a TN VED code.

**UZ.** Chapdagi ingichka panel doim ko‘rinib turadi. Unda:
- **Ishlar:** yuklaringiz ro‘yxati
- **Tarif kutubxonasi:** CSV fayldan yuklanadigan TN VED boj jadvali
- **Eksportlar:** saqlangan fayllar va agentlarning oldingi ishlari
- **Mijozlar:** importyor va eksportyorlaringiz
- **Sozlamalar** (pastda): to‘lov qoidalari, til, AI va broker profilingiz

Raqam faqat ichida biror narsa bo‘lsa chiqadi. Pastdagi `»` tugmasi menyuni kengaytirib, nomlarni ko‘rsatadi. Istalgan joyda **Ctrl+K** bosib ishga, grafa raqamiga (masalan "33") yoki TN VED kodiga o‘ting.

---

## 2. Cases / Ishlar

**EN. What it is for:** this is your daily home screen, with all shipments in one table.

**What is on it:**
- **Amber banner:** it appears if the tariff CSV is not imported yet. Without it, duty rates are only AI estimates. Click **Import CSV** to fix this.
- **Four numbers:** active drafts, unverified AI fields, pending corrections (KTD) and the current BRV (base amount, 440,000 UZS).
- **Search and filters:** search by case name, invoice, importer or GTD number. Filter by regime (IM-40 import, EX-10 export, KTD correction) or by status.
- **Table:** one row per case. The *Verification* column shows how many fields are verified and how many critical AI fields still need you.

**How to use it:** click **+ New case** to start a new shipment. Click a row to open it.

**UZ. Nima uchun:** bu har kungi asosiy ekraningiz, unda barcha yuklar bitta jadvalda.

**Unda nima bor:**
- **Sariq ogohlantirish:** tarif CSV hali yuklanmagan bo‘lsa chiqadi. Usiz boj stavkalari faqat AI taxmini bo‘ladi. Tuzatish uchun **Import CSV** ni bosing.
- **To‘rtta ko‘rsatkich:** faol qoralamalar, tekshirilmagan AI maydonlari, kutilayotgan tuzatishlar (KTD) va joriy BHM (bazaviy hisoblash miqdori, 440 000 so‘m).
- **Qidiruv va filtrlar:** ish nomi, invoys, importyor yoki BYuD raqami bo‘yicha qidiring. Rejim (IM-40 import, EX-10 eksport, KTD tuzatish) yoki holat bo‘yicha saralang.
- **Jadval:** har bir ish uchun bitta qator. *Tekshiruv* ustuni nechta maydon tekshirilganini va nechta muhim AI maydoni hali sizni kutayotganini ko‘rsatadi.

**Qanday ishlatiladi:** yangi yuk uchun **+ Yangi ish** ni bosing. Ishni ochish uchun qatorni bosing.

---

## 3. New case / Yangi ish

**EN. What it is for:** you set up a shipment and give the agents its documents.

**What is on it:**
- **Left card:**
  - case name
  - regime: IM-40 or EX-10
  - client
  - contract IDN (optional)
  - three switches: preliminary declaration (−20% fee), after-hours or off-site clearance (+25% BRV), and processing or transit
- **Right card:** a drop zone for files, with a checklist of the documents customs expects: invoice, packing list, CMR/AWB, contract or IDN, certificates and others. A green tick means that document is attached.

**How to use it:** drag the PDFs and scans onto the drop zone, then press **Extract & build draft**. To try the app without real files, use **Try sample documents**.

**UZ. Nima uchun:** yukni sozlaysiz va hujjatlarini agentlarga berasiz.

**Unda nima bor:**
- **Chap karta:**
  - ish nomi
  - rejim: IM-40 yoki EX-10
  - mijoz
  - shartnoma IDN (ixtiyoriy)
  - uchta kalit: dastlabki deklaratsiya (yig‘im −20%), ish vaqtidan tashqari yoki joyida rasmiylashtirish (+25% BHM), qayta ishlash yoki tranzit
- **O‘ng karta:** fayllar uchun joy, yonida bojxona kutadigan hujjatlar ro‘yxati: invoys, qadoqlash varaqasi, CMR/AWB, shartnoma yoki IDN, sertifikatlar va boshqalar. Yashil belgi hujjat biriktirilganini bildiradi.

**Qanday ishlatiladi:** PDF va skanlarni shu joyga torting, so‘ng **O‘qish va qoralama tuzish** ni bosing. Haqiqiy fayllarsiz sinab ko‘rish uchun **Namuna hujjatlarni sinash** dan foydalaning.

---

## 4. Case workbench / Ish maydoni

**EN.** Once a case is open, the top line shows:
- the regime
- the case name (click it to rename)
- the status
- a **Filed** badge, once you have filed the declaration
- the client selector
- the **⋯** menu, with: Export XML / PDF / JSON, Re-run agents, **Mark as filed on ED1**, **Start KTD correction** and Delete case

**Start KTD correction** appears only after you mark the declaration as filed. A correction makes no sense for a draft.

Below that line are three tabs: **Draft & Docs**, **Checks & Export** and **ED1 Browser Agent**. A correction case has a fourth tab, **Changes (KTD)**.

The bar at the bottom (hidden on the ED1 tab) shows:
- **errors:** they block signing
- **critical to verify:** HS codes, values, rates and payments that the AI filled
- **minor:** names, addresses, weights and similar fields
- **verified**
- the customs value and the total payable

Click the counts to jump to the next field that needs you. Each tab has one blue main button: **File on ED1** on the draft and **Export XML** on Checks & Export.

**UZ.** Ish ochilganda yuqori qatorda quyidagilar ko‘rinadi:
- rejim
- ish nomi (o‘zgartirish uchun bosing)
- holat
- deklaratsiyani topshirganingizdan keyin **Topshirilgan** belgisi
- mijoz tanlash
- **⋯** menyusi: XML / PDF / JSON eksporti, Agentlarni qayta ishga tushirish, **ED1 da topshirilgan deb belgilash**, **KTD tuzatishni boshlash** va Ishni o‘chirish

**KTD tuzatishni boshlash** faqat deklaratsiyani topshirilgan deb belgilaganingizdan keyin chiqadi. Qoralamani tuzatishning ma’nosi yo‘q.

Bu qator ostida uchta yorliq bor: **Qoralama va hujjatlar**, **Tekshiruv va eksport** va **ED1 brauzer agenti**. Tuzatish ishida to‘rtinchi yorliq ham bor: **O‘zgarishlar (KTD)**.

Pastki panel (ED1 yorlig‘ida yashiriladi) quyidagilarni ko‘rsatadi:
- **xatolar:** ular imzolashga to‘sqinlik qiladi
- **muhim, tekshirish kerak:** AI to‘ldirgan TN VED kodlari, qiymatlar, stavkalar va to‘lovlar
- **kichik:** nomlar, manzillar, vaznlar va shunga o‘xshash maydonlar
- **tekshirilgan**
- bojxona qiymati va to‘lanadigan jami summa

Sizni kutayotgan keyingi maydonga o‘tish uchun hisoblagichlarni bosing. Har bir yorliqda bitta ko‘k asosiy tugma bor: qoralamada **ED1 da topshirish**, Tekshiruv va eksportda **XML eksport**.

### 4.1 Draft & Docs / Qoralama va hujjatlar

**EN. What it is for:** you check and correct the declaration, box by box, next to the source documents. You will spend most of your time here.

**What is on it:**
- **Left: section list.** It has Header & parties, Transport, Commodity items, Payments and Attached docs. The red and amber numbers show where work is left.
- **Centre, top: the review card.** It shows whether the declaration is ready, a payment summary, **Must fix** rows with a button that takes you to the fix, and a folded **Double-check** list.
- **Centre: the form.** Every box has its official number, such as `[14]` or `[33]`, and a colored left edge.
- **Right: Source documents.** It shows the original invoice, CMR, contract and other documents. Click any field and the right document opens there, with the value highlighted. The ⤢ button widens the panel to 45% so scans are readable. The **Agents** tab holds the agents' progress and a chat where you can ask for changes.

**How to use it:**
1. Fix every **Must fix** row first.
2. Then go through the **critical** amber fields one by one: HS code, customs value, rates and payments. Each of them must be confirmed by hand.
3. **Confirm N minor fields** accepts only the low-risk fields of a section at once.
4. Press **Save draft** when you are done.

**UZ. Nima uchun:** deklaratsiyani manba hujjatlar yonida, grafama-grafa tekshirasiz va tuzatasiz. Vaqtingizning ko‘p qismi shu yerda o‘tadi.

**Unda nima bor:**
- **Chapda: bo‘limlar ro‘yxati.** Unda Sarlavha va taraflar, Transport, Tovarlar, To‘lovlar va Biriktirilgan hujjatlar bor. Qizil va sariq raqamlar qayerda ish qolganini ko‘rsatadi.
- **O‘rtada, tepada: tekshiruv kartasi.** U deklaratsiya tayyormi yoki yo‘qligini, to‘lovlar xulosasini, tuzatishga olib boradigan tugmali **Tuzatish shart** qatorlarini va yig‘ilgan **Qayta tekshiring** ro‘yxatini ko‘rsatadi.
- **O‘rtada: forma.** Har bir grafada rasmiy raqami, masalan `[14]` yoki `[33]`, va chapda rangli chiziq bor.
- **O‘ngda: Manba hujjatlar.** Asl invoys, CMR, shartnoma va boshqa hujjatlar shu yerda. Istalgan maydonni bossangiz, kerakli hujjat shu yerda ochiladi va qiymat belgilanadi. ⤢ tugmasi skanlar o‘qiladigan bo‘lishi uchun panelni 45% gacha kengaytiradi. **Agentlar** yorlig‘ida agentlarning ishi va o‘zgartirish so‘rash mumkin bo‘lgan chat bor.

**Qanday ishlatiladi:**
1. Avval barcha **Tuzatish shart** qatorlarini tuzating.
2. So‘ng **muhim** sariq maydonlarni birma-bir ko‘rib chiqing: TN VED kodi, bojxona qiymati, stavkalar va to‘lovlar. Ularning har biri qo‘lda tasdiqlanishi shart.
3. **N ta kichik maydonni tasdiqlash** bo‘limning faqat xavfi past maydonlarini bir yo‘la qabul qiladi.
4. Tugatgach, **Qoralamani saqlash** ni bosing.

### 4.2 Checks & Export / Tekshiruv va eksport

**EN. What it is for:** you see every remaining problem in plain words, then save the official customs XML file.

**What is on it:**
- **Validation:** each problem appears with its box number and who found it.
- **Customs XML check:** it lists the fields the official XML format needs that are still empty, and tells you where to fill each one: above, in Settings → Broker profile, or "assigned by ED1".
- **Raw XML:** it is folded by default. Click **Show raw XML** if you need to see it.

**How to use it:** when nothing red is left, press **Export XML**.

**UZ. Nima uchun:** qolgan barcha muammolarni oddiy so‘zlar bilan ko‘rasiz, so‘ng rasmiy bojxona XML faylini saqlaysiz.

**Unda nima bor:**
- **Tekshiruv:** har bir muammo grafa raqami va uni kim topgani bilan chiqadi.
- **Bojxona XML tekshiruvi:** rasmiy XML formati talab qiladigan, lekin hali bo‘sh maydonlar ro‘yxati. Har birini qayerda to‘ldirish ham aytiladi: yuqorida, Sozlamalar → Broker profili, yoki "ED1 beradi".
- **Xom XML:** u odatda yig‘ilgan bo‘ladi. Ko‘rish kerak bo‘lsa, **Xom XMLni ko‘rsatish** ni bosing.

**Qanday ishlatiladi:** qizil narsa qolmaganda **XML eksport** ni bosing.

### 4.3 ED1 Browser Agent / ED1 brauzer agenti

**EN. What it is for:** you work on the real ed1.customs.uz inside YukLaGo, with an assistant that can click and type for you.

**What is on it:**
- **Left: the live ED1 site,** with back, reload and home buttons and the address bar. A gray **You have control** badge shows when the agent is idle. A blue **🔒 Signing locked** badge shows while it works.
- **Right: the agent panel.** It has three actions:
  - **Upload, check and fix this declaration**
  - **Check clearance status & balance** (read-only)
  - a box where you tell the agent what to do in your own words

**How to use it:**
1. Log in to ED1 with your own E-IMZO. The agent never touches your key or PIN.
2. Choose a task. While the agent works:
   - a single blue cursor moves over the page and shows what it is doing (for example *Clicking "БАРЧА ХИЗМАТЛАР"*)
   - a thin blue frame and a small note at the bottom tell you the agent is busy
   - **signing is blocked in code**
3. To stop the agent at any moment, press **Esc** or the red **Stop & take over (Esc)** button.
4. When the agent finishes, a short result card tells you what happened and what to do next. The *Agent timeline* below it lists every step in plain words. *Technical log* shows the raw details.
5. If you are not logged in, the agent stops within a second and asks you to log in. Then press **Logged in? Continue**.
6. You sign yourself on the signing screen. Then mark the case as filed in the **⋯** menu.

**UZ. Nima uchun:** haqiqiy ed1.customs.uz da YukLaGo ichida ishlaysiz. Yordamchi siz uchun bosishi va yozishi mumkin.

**Unda nima bor:**
- **Chapda: jonli ED1 sayti,** orqaga, yangilash va bosh sahifa tugmalari hamda manzil qatori bilan. Agent ishlamayotganda kulrang **Boshqaruv sizda** belgisi chiqadi. Agent ishlayotganda ko‘k **🔒 Imzolash qulflangan** belgisi chiqadi.
- **O‘ngda: agent paneli.** Unda uchta amal bor:
  - **Deklaratsiyani yuklash, tekshirish va tuzatish**
  - **Rasmiylashtirish holati va balansni tekshirish** (faqat o‘qish)
  - agentga o‘z so‘zlaringiz bilan topshiriq yoziladigan maydon

**Qanday ishlatiladi:**
1. ED1 ga o‘z E-IMZO kalitingiz bilan kiring. Agent kalitingizga ham, PIN kodingizga ham tegmaydi.
2. Vazifani tanlang. Agent ishlayotganda:
   - sahifada bitta ko‘k kursor harakatlanadi va nima qilayotganini ko‘rsatadi (masalan *"БАРЧА ХИЗМАТЛАР" bosilmoqda*)
   - ingichka ko‘k ramka va pastdagi kichik yozuv agent bandligini bildiradi
   - **imzolash dastur kodida bloklangan**
3. Agentni istalgan paytda to‘xtatish uchun **Esc** ni yoki qizil **To‘xtatish va boshqaruvni olish (Esc)** tugmasini bosing.
4. Agent tugatgach, qisqa natija kartasi nima bo‘lganini va keyin nima qilishni aytadi. Uning ostidagi *Agent jarayoni* har bir qadamni oddiy so‘zlar bilan sanaydi. *Texnik jurnal* xom tafsilotlarni ko‘rsatadi.
5. Agar tizimga kirmagan bo‘lsangiz, agent bir soniyada to‘xtaydi va kirishni so‘raydi. Keyin **Kirdingizmi? Davom etish** ni bosing.
6. Imzolash ekranida o‘zingiz imzolaysiz. Keyin **⋯** menyusida ishni topshirilgan deb belgilang.

### 4.4 Changes (KTD) / O‘zgarishlar (KTD)

**EN. What it is for:** you correct a declaration that has already been filed.

**What is on it:**
- the original GTD number and the reason for the correction
- the Box 10 codes
- three totals: original payable, corrected payable and the difference (green means a refund, red means a surcharge)
- a table of every changed box, showing the old value and the new value

**How to use it:**
1. Open the filed case.
2. In the **⋯** menu, choose **Start KTD correction**.
3. Edit the boxes that need to change.
4. Check the difference, then export.

**UZ. Nima uchun:** allaqachon topshirilgan deklaratsiyani tuzatasiz.

**Unda nima bor:**
- asl BYuD raqami va tuzatish sababi
- 10-grafa kodlari
- uchta jami: asl to‘lov, tuzatilgan to‘lov va farq (yashil qaytarishni, qizil qo‘shimcha to‘lovni bildiradi)
- o‘zgargan har bir grafaning eski va yangi qiymati ko‘rsatilgan jadval

**Qanday ishlatiladi:**
1. Topshirilgan ishni oching.
2. **⋯** menyusidan **KTD tuzatishni boshlash** ni tanlang.
3. O‘zgarishi kerak bo‘lgan grafalarni tahrirlang.
4. Farqni tekshiring, so‘ng eksport qiling.

---

## 5. Tariff library / Tarif kutubxonasi

**EN. What it is for:** it holds the official TN VED duty, excise and export-duty rates. With this table loaded, payments come from real rates instead of AI estimates.

**How to use it:**
1. Drop the tariff CSV file onto the page.
2. Check the preview, then confirm.
3. Use the search box to look up any code.

**UZ. Nima uchun:** unda rasmiy TN VED boj, aksiz va eksport boji stavkalari saqlanadi. Bu jadval yuklangach, to‘lovlar AI taxmini o‘rniga haqiqiy stavkalardan hisoblanadi.

**Qanday ishlatiladi:**
1. Tarif CSV faylini sahifaga tashlang.
2. Oldindan ko‘rishni tekshiring, so‘ng tasdiqlang.
3. Istalgan kodni qidirish maydoni orqali toping.

---

## 6. Exports / Eksportlar

**EN. What it is for:** it is your record of what was saved and when. *Exported files* lists each XML, PDF or JSON file with its case and folder. *Agent runs* lists each run, with its status and duration.

**UZ. Nima uchun:** bu nima va qachon saqlanganining yozuvi. *Eksport qilingan fayllar* har bir XML, PDF yoki JSON faylni ishi va papkasi bilan ko‘rsatadi. *Agent ishlari* har bir ishga tushirishni holati va davomiyligi bilan ko‘rsatadi.

---

## 7. Clients / Mijozlar

**EN. What it is for:** it saves the importers and exporters you work with often: name, STIR, address and contact. Pick a client on a case, and its details fill the declaration instead of being read from the documents.

**UZ. Nima uchun:** tez-tez ishlaydigan importyor va eksportyorlaringizni saqlaydi: nomi, STIR, manzili va aloqa ma’lumotlari. Ishda mijozni tanlasangiz, uning ma’lumotlari deklaratsiyaga hujjatlardan o‘qilmasdan qo‘yiladi.

---

## 8. Settings / Sozlamalar

**EN.** Settings is the only place where the payment rules live.

- **Payment rules:**
  - **Base parameters:** the BRV (440,000 UZS), VAT and the default customs post
  - **Fee bands (PKM 55):** the clearance fee by customs value
  - **Special fees & discounts**
  - **Code tables:** Box 47, 24 and 44, KTD and payment-method codes
- **Language:** O‘zbekcha, Русский or English. The change applies at once, and agent reports follow it.
- **AI & API key:** paste your Anthropic key and press **Test**. Model, reasoning, web search and local test mode are under **Advanced (developer)**. Brokers don't need to touch them.
- **Broker profile:** your company, STIR, licence number and declarant name. These fill Box 14 and Box 54, so fill them once and the Box 14 error disappears.
- **Legal sources:** the laws and instructions the agents follow.

When you change something, a bar appears at the bottom: press **Save changes**.

**UZ.** To‘lov qoidalari faqat Sozlamalarda saqlanadi.

- **To‘lov qoidalari:**
  - **Asosiy parametrlar:** BHM (440 000 so‘m), QQS va asosiy bojxona posti
  - **Yig‘im oraliqlari (VMQ 55):** bojxona qiymatiga qarab rasmiylashtirish yig‘imi
  - **Maxsus yig‘imlar va chegirmalar**
  - **Kod jadvallari:** 47, 24 va 44-grafalar, KTD va to‘lov usuli kodlari
- **Til:** O‘zbekcha, Русский yoki English. O‘zgarish darhol qo‘llanadi, agent hisobotlari ham shu tilda bo‘ladi.
- **AI va API kalit:** Anthropic kalitingizni kiriting va **Test** ni bosing. Model, fikrlash darajasi, veb-qidiruv va lokal test rejimi **Kengaytirilgan (dasturchi uchun)** bo‘limida. Brokerlar ularga tegishi shart emas.
- **Broker profili:** kompaniyangiz, STIR, litsenziya raqami va deklarant ismi. Ular 14 va 54-grafalarni to‘ldiradi, shuning uchun bir marta to‘ldiring va 14-grafa xatosi yo‘qoladi.
- **Huquqiy manbalar:** agentlar amal qiladigan qonun va yo‘riqnomalar.

Biror narsani o‘zgartirsangiz, pastda panel chiqadi: **O‘zgarishlarni saqlash** ni bosing.

---

## 9. A normal day, start to finish / Oddiy ish kuni, boshidan oxirigacha

**EN.**
1. Cases → **+ New case**, drop the documents, then press **Extract & build draft**.
2. **Draft & Docs:** fix the Must fix rows and check the critical fields against the source documents.
3. **Checks & Export:** make sure nothing red is left.
4. **File on ED1:** log in with E-IMZO and press **Upload, check and fix**.
5. When the result says *Ready for you to sign*, sign it yourself in ED1.
6. Use **⋯ → Mark as filed on ED1**. If something changes later, use **⋯ → Start KTD correction**.

**UZ.**
1. Ishlar → **+ Yangi ish**, hujjatlarni tashlang, so‘ng **O‘qish va qoralama tuzish** ni bosing.
2. **Qoralama va hujjatlar:** Tuzatish shart qatorlarini tuzating va muhim maydonlarni manba hujjatlar bilan solishtiring.
3. **Tekshiruv va eksport:** qizil narsa qolmaganiga ishonch hosil qiling.
4. **ED1 da topshirish:** E-IMZO bilan kiring va **Deklaratsiyani yuklash, tekshirish va tuzatish** ni bosing.
5. Natija *Imzolashga tayyor* desa, ED1 da o‘zingiz imzolang.
6. **⋯ → ED1 da topshirilgan deb belgilash** dan foydalaning. Keyinroq biror narsa o‘zgarsa, **⋯ → KTD tuzatishni boshlash** dan foydalaning.
