import { fmt } from '@chekmayman/core';
import { BRV, fine, type Articles } from '../articles';

/*
 * Статьи Bilim, мастер-текст: узбекская латиница 1995. Факты и источники: articles.ts.
 * Тон спокойный: факты без пугалок и морали. Суммы штрафов считаются от БРВ.
 */

const som = (n: number) => `${fmt(n)} soʻm`;

export const ARTICLES_UZ: Articles = {
  craving: {
    title: 'Chekkingiz kelganda',
    lead: 'Chekish istagi toʻlqindek keladi va 3–5 daqiqada oʻz-oʻzidan bosiladi. Muhimi: shu daqiqalarni chekmasdan oʻtkazish.',
    blocks: [
      {
        points: [
          ['Chekishni 5 daqiqaga kechiktiring', 'Ilovada «Chekkim kelyapti» boʻlimini oching: nafas mashqi va taymer aynan shu vaqtga moʻljallangan.'],
          ['Biroz harakatlaning', 'Tez yurish yoki zinadan bir-ikki qavat koʻtarilish istakni darhol kamaytiradi, taʼsiri 50 daqiqagacha saqlanadi.'],
          ['Boshqa joyga oʻting', 'Odatda chekadigan joyingizdan uzoqlashing, bir stakan sovuq suv iching.'],
          ['Sekin nafas oling', 'Toʻrtgacha sanab nafas oling, oltigacha sanab chiqaring.'],
          ['Nega tashlayotganingizni eslang', 'Tashlash sabablaringizni profilda yozib qoʻying: chekkingiz kelganda ular ekranda paydo boʻladi.'],
        ],
      },
      { help: true },
      { h: 'Vaqt oʻtgan sari osonlashadi' },
      { p: 'Birinchi haftalarda istak tez-tez keladi. 4–6 haftadan keyin u ancha siyraklashadi.' },
      { label: 'Dorilar', note: 'Chekishni tashlashga yordam beradigan dorilar bor: ular tashlash ehtimolini taxminan bir yarim baravar oshiradi. Sizga mos keladimi, buni shifokor hal qiladi.' },
    ],
  },

  trap: {
    title: '«Bitta sigaret» tuzogʻi',
    lead: '«Bittasidan hech narsa boʻlmaydi»: chekishni tashlayotganlar koʻpincha aynan shu tuzoqqa tushadi. Bu haqda nimalar maʼlum:',
    blocks: [
      {
        points: [
          ['«Bitta» kamdan-kam bitta boʻlib qoladi', 'Bir tadqiqotga koʻra, tashlagandan keyin chekib qoʻyganlarning 95 foizi yana muntazam chekishga qaytgan. Gap iroda kuchida emas: qaramlikning tabiati shunday.'],
          ['Birinchi ikki hafta hal qiluvchi', 'Ikkinchi haftada birorta ham sigaret chekmaganlar butunlay tashlashga bir necha baravar koʻproq muvaffaq boʻlgan.'],
          ['Miya hali ham nikotinga moslashgan', 'Hozir miyada nikotin retseptorlari odatdagidan koʻp, bitta sigaret ularning deyarli hammasini band qiladi. Ularning soni 1,5–3 oyda meʼyorga qaytadi.'],
          ['Gap faqat nikotinda emas', 'Hatto nikotinsiz sigaret ham yana chekib ketish ehtimolini ikki baravar oshirgan: odatning oʻzi chekishga undaydi.'],
          ['Bir marta chekib qoʻyish hali magʻlubiyat emas', '«Chekib qoʻydim-ku, endi nima farqi bor» degan fikr keyingi sigaretga yetaklaydi. Shu bittada toʻxtang: keyingisini chekmaslik mumkin.'],
          ['«Bir marta ham tortmaslik» osonroq', 'Belgilangan kundan boshlab butunlay tashlash asta-sekin kamaytirishdan koʻra yaxshiroq natija beradi.'],
        ],
      },
      { label: 'Chekib qoʻygan boʻlsangiz', note: 'Ilovada belgilang: chekmagan kunlaringiz va tejalgan pul saqlanib qoladi.', lapse: true },
    ],
  },

  harm: {
    title: 'Zarar va kasalliklar',
    lead: 'Chekish deyarli barcha aʼzolarga zarar yetkazadi. Yaxshi tomoni shundaki, tashlagandan keyin xavf kamaya boshlaydi: qanchalik erta tashlasangiz, foydasi shunchalik koʻp.',
    blocks: [
      {
        facts: [
          ['Oʻpka saratoni', 'xavfi 15–30 baravar yuqori'],
          ['Boshqa saraton turlari', 'ogʻiz boʻshligʻi, halqum, hiqildoq, qiziloʻngach, siydik pufagi, buyrak va meʼda osti bezi saratoni'],
          ['Infarkt va insult', 'har birining xavfi 2–4 baravar yuqori'],
          ['Oʻpkaning surunkali obstruktiv kasalligi', 'undan oʻlim holatlarining 10 tadan 8 tasigacha chekish bilan bogʻliq'],
          ['2-tur qandli diabet', 'xavfi 30–40 foiz yuqori'],
        ],
      },
      { h: 'Homiladorlik va yaqinlar' },
      {
        facts: [
          ['Homiladorlik', 'oʻlik tugʻilish 47 foiz koʻproq uchraydi, chala tugʻilish va chaqaloqning kam vazn bilan tugʻilish xavfi ortadi'],
          ['Passiv chekish', 'yaqinlaringizda yurak kasalliklari, insult va oʻpka saratoni 20–30 foiz koʻproq uchraydi'],
        ],
      },
      { p: 'Dunyoda tamaki har yili 7 milliondan ortiq odamning oʻlimiga sabab boʻladi. Oʻzbekistonda kattalarning qariyb yarmi (47 foizi) uyda boshqalarning tamaki tutunini yutadi.' },
      { h: 'Vayp, qizdiriladigan tamaki va nos' },
      { p: 'Bular sigaretga xavfsiz muqobil emas. Oʻzbekistonda 2026-yil 1-martdan vayplar taqiqlangan, qizdiriladigan tamakining chekishni tashlashga yordam berishi esa isbotlanmagan. Nos ogʻiz boʻshligʻi, qiziloʻngach va meʼda osti bezi saratoniga olib keladi.' },
    ],
  },

  law: {
    title: 'Qonun va jarimalar',
    lead: 'Oʻzbekistonda tamaki va vayplar haqidagi 2023-yil 24-maydagi qonun (OʻRQ-844) amal qiladi. Asosiy qoidalar va jarimalar:',
    blocks: [
      {
        facts: [
          ['Yosh chegarasi', 'tamaki mahsulotlari faqat 21 yoshdan sotiladi'],
          ['Vayplar', '2026-yil 1-martdan vayplar va ularga moʻljallangan suyuqliklar muomalasi butunlay taqiqlangan'],
          ['Qalyon', 'faqat alohida qalyonxonalarda, oddiy kafeda mumkin emas'],
        ],
      },
      { h: 'Qayerda chekish mumkin emas' },
      {
        list: [
          'Kafe, restoran va doʻkonlarda',
          'Har qanday transport va taksida, bekatlarda va metroda',
          'Vokzal va aeroportga kirish joyidan 5 metr masofagacha',
          'Koʻp kvartirali uylarning podyezdlari va liftlarida',
          'Bolalar va sport maydonchalarida, bogʻlar va plyajlarda',
          'Kasalxonalar, maktablar va ish joylarida',
        ],
      },
      { h: 'Jarimalar' },
      {
        strong: true,
        facts: [
          ['Taqiqlangan joyda chekish', `taxminan ${som(fine(1 / 3))}`],
          ['Samolyotda chekish', som(fine(2))],
          ['Vayp sotib olish yoki saqlash', `${som(fine(1))} va musodara`],
          ['Xuddi shu, bir yil ichida takroran', `${fmt(fine(2))} soʻmdan ${fmt(fine(5))} soʻmgacha`],
          ['Vayp sotish', `${fmt(fine(100) / 1e6)} mln soʻmdan ${fmt(fine(200) / 1e6)} mln soʻmgacha`, 'Koʻp miqdorda yoki jarimadan keyin takrorlansa, jinoiy javobgarlik'],
        ],
      },
      { p: `Jarimalar bazaviy hisoblash miqdori (BHM) asosida belgilanadi: 2026-yil 1-sentabrdan BHM ${som(BRV)}. Vaypni oʻz ixtiyori bilan topshirgan kishi javobgarlikdan ozod qilinadi.` },
    ],
  },

  islam: {
    title: 'Islom nima deydi',
    lead: 'Koʻplab ulamolar chekishni harom deb hisoblaydi: u sogʻliqqa zarar yetkazadi, salomatlikni asrash esa dinda buyurilgan.',
    blocks: [
      { quote: '«Oʻzingizni halokatga tashlamang»', cite: 'Baqara surasi, 195-oyat' },
      { p: 'Oʻzbekiston musulmonlari idorasi Fatvo markazi ham sigaret chekish va nos otish halol emasligini, musulmon bu odatlarni tark etishi lozimligini taʼkidlaydi.' },
      { p: 'Ilgari ulamolarning ayrimlari chekishni «makruh», ayrimlari «harom» deb hisoblagan. Chekishning zarari isbotlangach, ulamolarning koʻpchiligi uni harom deb hisoblay boshlagan.' },
      { p: 'Koʻpchilik Ramazon oyida tashlaydi: roʻza tutganda kunduzi baribir chekilmaydi, odat esa susayadi.' },
      { label: 'Diniy savollar', note: 'Oʻzingiz ishonadigan imomdan soʻragan maʼqul.' },
    ],
  },

  history: {
    title: 'Sigaret tarixi',
    lead: 'Sigaret millionlab odamlarning odatiga oʻz-oʻzidan aylanmagan. Uni reklama qilishgan, zarari haqida esa uzoq vaqt sukut saqlashgan.',
    blocks: [
      { h: 'Sigaret qanday ommalashdi' },
      {
        steps: [
          ['1492-yilgacha', 'Tamaki Amerika xalqlari uchun marosimlarda ishlatiladigan oʻsimlik boʻlgan. Kolumb u haqidagi ilk yozuvlarni Yevropaga olib keladi.'],
          ['1881', 'Bonsak mashinasi daqiqasiga yuzlab sigaret ishlab chiqaradi. Keyingi oʻn yilda Jeyms Dyuk AQSh bozorining 90 foizdan koʻprogʻini egallaydi.'],
          ['1914–1918', 'Birinchi jahon urushida sigaretlar frontga tonnalab joʻnatiladi, AQSh askarlariga kuniga 4 tadan beriladi.'],
          ['1929', '«Ozodlik mashʼallari»: «Lakki Strayk» brendi buyurtmasi bilan Nyu-Yorkdagi paradga chekayotgan ayollar ozodlik ramzi sifatida olib chiqiladi.'],
          ['1939–1945', 'Sigaret askar ratsioniga kiradi. Qizil Armiyada 1941-yildan kuniga 20 gramm maxorka berilgan. Bir tadqiqotga koʻra, AQSh faxriylarining yurak kasalliklari va oʻpka saratonidan qoʻshimcha oʻlim holatlarining 35–79 foizi harbiy xizmat paytida chekish bilan bogʻliq.'],
          ['1946', '«Shifokorlar koʻproq „Kemel“ chekadi» reklamasi: soʻrovdan oldin shifokorlarga bepul sigaret bloklari tarqatilgan.'],
        ],
      },
      { h: 'Zarari qanday yashirildi' },
      {
        steps: [['1950–1964', 'Doll va Hill chekish oʻpka saratoniga olib kelishini isbotlaydi. 1964-yilda buni AQSh bosh sanitariya shifokori rasman tan oladi.']],
      },
      { quote: '«Biz qaramlikka olib keladigan nikotin sotamiz»', cite: 'Tamaki kompaniyasi yuristi, xizmat xati, 1963-yil' },
      {
        steps: [
          ['2006', 'AQSh sudi tamaki kompaniyalari odamlarni qaramlikda ushlab turish uchun sigaretlarni oʻzgartirgan deb topadi.'],
          ['2012', 'Oʻzbekiston JSSTning Tamakiga qarshi kurash boʻyicha doiraviy konvensiyasiga qoʻshiladi.'],
        ],
      },
    ],
  },
};
