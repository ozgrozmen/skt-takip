import { PrismaClient } from '@prisma/client';
import { normalizeIngredientKey } from '../src/utils/normalize';

const prisma = new PrismaClient();

interface SeedRecipe {
  title: string;
  description: string;
  category: string;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  difficulty: string;
  instructions: string[];
  ingredients: Array<{ name: string; amount?: string; isOptional?: boolean }>;
}

export const RECIPES: SeedRecipe[] = [
  {
    title: 'Gofretli Muzlu Sütlü Tatlı',
    description: 'Muzla tatlandırılan nişastalı muhallebi.',
    category: 'Tatlı',
    prepMinutes: 15,
    cookMinutes: 8,
    servings: 2,
    difficulty: 'Kolay',
    instructions: [
      'Soğuk sütle nişastayı çırpın. Orta ateşte karıştırarak koyulaştırın ve kaynadıktan sonra bir dakika daha pişirin.',
      'Ocaktan alıp ezilmiş muzu karıştırın ve iki kaseye bölün.',
      'Ilıyınca gofreti ufalayıp servis öncesinde üstüne serpin.',
    ],
    ingredients: [
      { name: 'Süt', amount: '400 ml' },
      { name: 'Muz', amount: '1 adet' },
      { name: 'Nişasta', amount: '2 yemek kaşığı' },
      { name: 'Gofret', amount: '40 g' },
    ],
  },
  {
    title: 'Gofretli Yoğurt Kasesi',
    description: 'Soğuk yoğurt ve çıtır gofretle iki küçük porsiyon.',
    category: 'Tatlı',
    prepMinutes: 5,
    cookMinutes: 0,
    servings: 2,
    difficulty: 'Kolay',
    instructions: [
      'Yoğurdu pürüzsüz olana kadar çırpıp iki kaseye bölün.',
      'Gofreti iri parçalar halinde kırın. Yarısını yoğurda katın, kalanını üstüne serpip hemen servis edin.',
    ],
    ingredients: [
      { name: 'Yoğurt', amount: '300 g' },
      { name: 'Gofret', amount: '50 g' },
    ],
  },
  {
    title: 'Çikolatalı Sütlü Milkshake',
    description: 'Dondurmalı, yoğun çikolatalı soğuk içecek.',
    category: 'Tatlı',
    prepMinutes: 10,
    cookMinutes: 3,
    servings: 2,
    difficulty: 'Kolay',
    instructions: [
      'Sütün 50 ml kadarını ısıtın. Ocaktan alıp kıyılmış çikolatayı içinde eritin.',
      'Kalan soğuk sütü ekleyip karışımı soğutun.',
      'Dondurmayla blenderdan geçirip iki bardağa paylaştırın.',
    ],
    ingredients: [
      { name: 'Çikolata', amount: '40 g' },
      { name: 'Süt', amount: '300 ml' },
      { name: 'Dondurma', amount: '120 g' },
    ],
  },
  {
    title: 'Bisküvili Sütlü Tatlı',
    description: 'Bisküvi katları arasında vanilyasız sade muhallebi.',
    category: 'Tatlı',
    prepMinutes: 35,
    cookMinutes: 8,
    servings: 2,
    difficulty: 'Kolay',
    instructions: [
      'Süt, şeker ve nişastayı tencerede çırpın. Karıştırarak koyulaştırın ve kaynayınca bir dakika daha pişirin.',
      'İki kupun tabanına kırılmış bisküvi koyun. Muhallebi ve bisküviyi dönüşümlü ekleyin.',
      'Ilıyan kupları buzdolabında 30 dakika dinlendirin.',
    ],
    ingredients: [
      { name: 'Bisküvi', amount: '80 g' },
      { name: 'Süt', amount: '400 ml' },
      { name: 'Nişasta', amount: '2 yemek kaşığı' },
      { name: 'Şeker', amount: '1 yemek kaşığı' },
    ],
  },
  {
    title: 'Çikolatalı Muzlu Tost',
    description: 'Dilimlenmiş muz ve erimiş çikolatayla sıcak tatlı tost.',
    category: 'Tatlı',
    prepMinutes: 5,
    cookMinutes: 4,
    servings: 2,
    difficulty: 'Kolay',
    instructions: [
      'Muzu ince dilimleyin. Çikolatayı küçük parçalara ayırın.',
      'İki dilim ekmeğe muz ve çikolatayı paylaştırıp kalan dilimlerle kapatın.',
      'Isınmış tost makinesinde ekmek kızarıp çikolata eriyene kadar 3–4 dakika pişirin.',
    ],
    ingredients: [
      { name: 'Ekmek', amount: '4 dilim' },
      { name: 'Muz', amount: '1 adet' },
      { name: 'Çikolata', amount: '50 g' },
    ],
  },
  {
    title: 'Menemen',
    description: 'SKT’si yaklaşan domates, biber ve yumurtaları kurtaran klasik kahvaltılık.',
    category: 'Kahvaltı',
    prepMinutes: 10,
    cookMinutes: 12,
    servings: 2,
    difficulty: 'Kolay',
    instructions: [
      'Biberleri ince doğrayıp zeytinyağında yumuşayana kadar kavurun.',
      'Kabuğu soyulup doğranmış domatesleri ekleyip suyunu çekene kadar pişirin.',
      'Yumurtaları kırıp tuz ve karabiber ile karıştırarak 3-4 dakika pişirin.',
    ],
    ingredients: [
      { name: 'Yumurta', amount: '3 adet' },
      { name: 'Domates', amount: '3 adet' },
      { name: 'Yeşil Biber', amount: '2 adet' },
      { name: 'Zeytinyağı', amount: '2 yemek kaşığı', isOptional: true },
      { name: 'Kaşar Peyniri', amount: '50 g', isOptional: true },
    ],
  },
  {
    title: 'Sebzeli Kaşarlı Omlet',
    description: 'Dolaptaki yumurta, peynir ve sebzelerle 10 dakikada hazırlanan doyurucu öğün.',
    category: 'Kahvaltı',
    prepMinutes: 5,
    cookMinutes: 8,
    servings: 1,
    difficulty: 'Kolay',
    instructions: [
      'Yumurtaları süt, tuz ve karabiberle çırpın.',
      'Doğranmış sebzeleri tavada 2 dakika soteleyin.',
      'Yumurtalı karışımı döküp üzerine rendelenmiş kaşar peyniri ekleyin ve katlayarak pişirin.',
    ],
    ingredients: [
      { name: 'Yumurta', amount: '2 adet' },
      { name: 'Kaşar Peyniri', amount: '40 g' },
      { name: 'Süt', amount: '2 yemek kaşığı', isOptional: true },
      { name: 'Biber', amount: '1 adet', isOptional: true },
      { name: 'Maydanoz', amount: '1 tutam', isOptional: true },
    ],
  },
  {
    title: 'Sütlü İrmik Tatlısı',
    description: 'Son kullanma tarihi yaklaşan sütleri değerlendirmek için hafif ve pratik tatlı.',
    category: 'Tatlı',
    prepMinutes: 5,
    cookMinutes: 15,
    servings: 4,
    difficulty: 'Kolay',
    instructions: [
      'Süt, irmik ve şekeri tencerede karıştırarak orta ateşte kaynayana kadar pişirin.',
      'Kıvam alınca vanilya ve tereyağını ekleyip karıştırın.',
      'Kaselere paylaştırıp soğuduktan sonra tarçınla servis edin.',
    ],
    ingredients: [
      { name: 'Süt', amount: '1 litre' },
      { name: 'İrmik', amount: '1 su bardağı' },
      { name: 'Şeker', amount: '1 su bardağı' },
      { name: 'Tereyağı', amount: '1 yemek kaşığı', isOptional: true },
    ],
  },
  {
    title: 'Yoğurtlu Yayla Çorbası',
    description: 'Yaklaşan yoğurt ve yumurtayı değerlendiren besleyici geleneksel çorba.',
    category: 'Çorba',
    prepMinutes: 10,
    cookMinutes: 20,
    servings: 4,
    difficulty: 'Kolay',
    instructions: [
      'Pirinci su ile haşlayın.',
      'Yoğurt, un ve yumurtayı bir kasede pürüzsüz olana kadar çırpın.',
      'Sıcak sudan azar azar ekleyerek terbiyeyi ılıtın ve tencereye dökün.',
      'Üzerine tereyağında yakılmış nane gezdirerek servis edin.',
    ],
    ingredients: [
      { name: 'Yoğurt', amount: '1.5 su bardağı' },
      { name: 'Yumurta', amount: '1 adet' },
      { name: 'Pirinç', amount: '1/2 çay bardağı' },
      { name: 'Un', amount: '2 yemek kaşığı' },
      { name: 'Tereyağı', amount: '1 yemek kaşığı', isOptional: true },
    ],
  },
  {
    title: 'Kremalı Mantarlı Makarna',
    description: 'Krema ve mantarı hızlıca tükettiren restoran lezzetinde pratik makarna.',
    category: 'Ana Yemek',
    prepMinutes: 10,
    cookMinutes: 18,
    servings: 2,
    difficulty: 'Kolay',
    instructions: [
      'Makarnayı tuzlu suda haşlayın.',
      'Dilimlenmiş mantarları sarımsakla yüksek ateşte soteleyin.',
      'Krema ve baharatları ekleyip 3 dakika kaynatın, haşlanan makarna ile harmanlayın.',
    ],
    ingredients: [
      { name: 'Makarna', amount: '250 g' },
      { name: 'Krema', amount: '200 ml' },
      { name: 'Mantar', amount: '250 g' },
      { name: 'Sarımsak', amount: '2 diş', isOptional: true },
      { name: 'Kaşar Peyniri', amount: '50 g', isOptional: true },
    ],
  },
  {
    title: 'Fırında Kremalı Tavuk',
    description: 'Tavuk göğsü ve süt ürünlerini değerlendirmek için yumuşacık fırın yemeği.',
    category: 'Ana Yemek',
    prepMinutes: 15,
    cookMinutes: 30,
    servings: 3,
    difficulty: 'Orta',
    instructions: [
      'Tavukları küp doğrayıp baharatlarla harmanlayın.',
      'Fırın kabına alıp üzerine krema ve rendelenmiş kaşar ekleyin.',
      '190 derece fırında üzeri kızarana kadar yaklaşık 30 dakika pişirin.',
    ],
    ingredients: [
      { name: 'Tavuk Göğsü', amount: '500 g' },
      { name: 'Krema', amount: '200 ml' },
      { name: 'Kaşar Peyniri', amount: '100 g' },
      { name: 'Patates', amount: '2 adet', isOptional: true },
    ],
  },
  {
    title: 'Sebzeli Tavuk Sote',
    description: 'Buzdolabındaki biber, domates ve tavukla tek tavada pratik akşam yemeği.',
    category: 'Ana Yemek',
    prepMinutes: 15,
    cookMinutes: 20,
    servings: 3,
    difficulty: 'Kolay',
    instructions: [
      'Tavukları kızgın tavada mühürleyin.',
      'Soğan ve biberleri ekleyip 5 dakika soteleyin.',
      'Domates, salça ve baharatlarla kısık ateşte 12 dakika pişirin.',
    ],
    ingredients: [
      { name: 'Tavuk', amount: '500 g' },
      { name: 'Biber', amount: '2 adet' },
      { name: 'Domates', amount: '2 adet' },
      { name: 'Soğan', amount: '1 adet' },
      { name: 'Domates Salçası', amount: '1 yemek kaşığı', isOptional: true },
    ],
  },
  {
    title: 'Bayat Ekmek Pizzası',
    description: 'SKT’si gelen tost ekmeği, peynir ve sucuk/sosis gibi şarküteri ürünlerini kurtarır.',
    category: 'Atıştırmalık',
    prepMinutes: 10,
    cookMinutes: 12,
    servings: 2,
    difficulty: 'Kolay',
    instructions: [
      'Ekmek dilimlerinin üzerine salçalı sos sürün.',
      'Rendelenmiş kaşar, sucuk, domates ve biber dizin.',
      '190 derecede peynir eriyip kızarana kadar 10-12 dakika fırınlayın.',
    ],
    ingredients: [
      { name: 'Ekmek', amount: '6 dilim' },
      { name: 'Kaşar Peyniri', amount: '120 g' },
      { name: 'Sucuk', amount: '80 g', isOptional: true },
      { name: 'Domates Salçası', amount: '1 yemek kaşığı' },
      { name: 'Biber', amount: '1 adet', isOptional: true },
    ],
  },
  {
    title: 'Muzlu Yulaflı Smoothie',
    description: 'Olgunlaşan muz, süt veya yoğurt ile 3 dakikada sağlıklı içecek.',
    category: 'İçecek',
    prepMinutes: 5,
    cookMinutes: 0,
    servings: 1,
    difficulty: 'Kolay',
    instructions: [
      'Muzu dilimleyip blender haznesine alın.',
      'Süt, yoğurt ve yulafı ekleyip pürüzsüz olana kadar çekin.',
      'İsteğe bağlı bal veya tarçınla soğuk servis edin.',
    ],
    ingredients: [
      { name: 'Muz', amount: '1 adet' },
      { name: 'Süt', amount: '1 su bardağı' },
      { name: 'Yulaf', amount: '2 yemek kaşığı', isOptional: true },
      { name: 'Yoğurt', amount: '2 yemek kaşığı', isOptional: true },
    ],
  },
  {
    title: 'Kıymalı Domatesli Makarna',
    description: 'Kıyma ve domates sosunu hızlıca değerlendiren doyurucu klasik tarif.',
    category: 'Ana Yemek',
    prepMinutes: 10,
    cookMinutes: 20,
    servings: 3,
    difficulty: 'Kolay',
    instructions: [
      'Soğan ve kıymayı tavada kavurun.',
      'Domates ve salçayı ekleyip sos kıvamına gelene kadar pişirin.',
      'Haşlanmış makarna ile karıştırarak sıcak servis edin.',
    ],
    ingredients: [
      { name: 'Makarna', amount: '300 g' },
      { name: 'Kıyma', amount: '250 g' },
      { name: 'Domates', amount: '2 adet' },
      { name: 'Soğan', amount: '1 adet' },
      { name: 'Domates Salçası', amount: '1 yemek kaşığı', isOptional: true },
    ],
  },
  {
    title: 'Yoğurtlu Semizotu / Ispanak Salatası',
    description: 'Yeşillik ve yoğurdu değerlendiren ferahlatıcı meze.',
    category: 'Salata & Meze',
    prepMinutes: 10,
    cookMinutes: 0,
    servings: 2,
    difficulty: 'Kolay',
    instructions: [
      'Yeşillikleri iyice yıkayıp kurulayın ve doğrayın.',
      'Sarımsaklı süzme veya normal yoğurt ile karıştırın.',
      'Üzerine zeytinyağı ve pul biber gezdirin.',
    ],
    ingredients: [
      { name: 'Yoğurt', amount: '1.5 su bardağı' },
      { name: 'Ispanak', amount: '1 bağ' },
      { name: 'Sarımsak', amount: '1 diş', isOptional: true },
      { name: 'Zeytinyağı', amount: '1 yemek kaşığı', isOptional: true },
    ],
  },
  {
    title: 'Peynirli Çırpılmış Yumurta Tostu',
    description: 'Beyaz peynir, süt ve yumurta ile 8 dakikada sıcak sandviç.',
    category: 'Kahvaltı',
    prepMinutes: 5,
    cookMinutes: 6,
    servings: 1,
    difficulty: 'Kolay',
    instructions: [
      'Yumurta ve sütü çırpıp kısık ateşte karıştırarak pişirin.',
      'Kızarmış ekmek dilimlerinin üzerine peynir ve yumurtayı yerleştirin.',
      'Taze domates veya maydanozla servis edin.',
    ],
    ingredients: [
      { name: 'Ekmek', amount: '2 dilim' },
      { name: 'Yumurta', amount: '2 adet' },
      { name: 'Beyaz Peynir', amount: '50 g' },
      { name: 'Süt', amount: '1 yemek kaşığı', isOptional: true },
    ],
  },
  {
    title: 'Mercimek Çorbası',
    description: 'Havuç, patates ve soğanları değerlendiren besleyici klasik çorba.',
    category: 'Çorba',
    prepMinutes: 10,
    cookMinutes: 25,
    servings: 4,
    difficulty: 'Kolay',
    instructions: [
      'Doğranmış soğan, havuç ve patatesi yağda hafifçe çevirin.',
      'Yıkanmış kırmızı mercimek ve sıcak suyu ekleyip yumuşayana kadar pişirin.',
      'Blenderdan geçirip baharatlarla servis edin.',
    ],
    ingredients: [
      { name: 'Kırmızı Mercimek', amount: '1 su bardağı' },
      { name: 'Havuç', amount: '1 adet' },
      { name: 'Patates', amount: '1 adet' },
      { name: 'Soğan', amount: '1 adet' },
    ],
  },
  {
    title: 'Sütlaç',
    description: 'Süt tüketimini hızlandırmak için fırında veya tencerede klasik sütlaç.',
    category: 'Tatlı',
    prepMinutes: 10,
    cookMinutes: 25,
    servings: 4,
    difficulty: 'Orta',
    instructions: [
      'Pirinci suyla yumuşayana kadar haşlayın.',
      'Sütü ekleyip kaynatın, ardından şeker ve nişastalı su karışımını ilave edin.',
      'Kıvam alınca kaselere döküp soğutun.',
    ],
    ingredients: [
      { name: 'Süt', amount: '1 litre' },
      { name: 'Pirinç', amount: '1/2 su bardağı' },
      { name: 'Şeker', amount: '1 su bardağı' },
    ],
  },
  {
    title: 'Ton Balıklı Mısırlı Salata',
    description: 'Konserve ton balığı ve yeşillikleri değerlendiren hafif öğün.',
    category: 'Salata & Meze',
    prepMinutes: 10,
    cookMinutes: 0,
    servings: 2,
    difficulty: 'Kolay',
    instructions: [
      'Yeşillikleri, domatesi ve salatalığı doğrayın.',
      'Süzülmüş ton balığı ve mısırı ekleyin.',
      'Limon suyu ve zeytinyağı ile harmanlayın.',
    ],
    ingredients: [
      { name: 'Ton Balığı', amount: '160 g' },
      { name: 'Mısır', amount: '4 yemek kaşığı' },
      { name: 'Marul', amount: '1/2 demet' },
      { name: 'Domates', amount: '1 adet', isOptional: true },
      { name: 'Limon', amount: '1/2 adet', isOptional: true },
    ],
  },
  {
    title: 'Mücver',
    description: 'Kabak, yumurta, peynir ve yeşillikleri değerlendiren fırında veya tavada mücver.',
    category: 'Ana Yemek',
    prepMinutes: 15,
    cookMinutes: 15,
    servings: 3,
    difficulty: 'Kolay',
    instructions: [
      'Kabakları rendeleyip suyunu iyice sıkın.',
      'Yumurta, beyaz peynir, un ve doğranmış dereotunu ekleyin.',
      'Tavada az yağda veya fırında altın rengini alana kadar pişirin.',
    ],
    ingredients: [
      { name: 'Kabak', amount: '3 adet' },
      { name: 'Yumurta', amount: '2 adet' },
      { name: 'Beyaz Peynir', amount: '80 g' },
      { name: 'Un', amount: '3 yemek kaşığı' },
      { name: 'Yoğurt', amount: '3 yemek kaşığı', isOptional: true },
    ],
  },
  {
    title: 'Peynirli Ispanaklı Börek (Tavada)',
    description: 'Yufka, ıspanak ve peyniri değerlendiren pratik tava böreği.',
    category: 'Hamur İşi',
    prepMinutes: 15,
    cookMinutes: 15,
    servings: 4,
    difficulty: 'Orta',
    instructions: [
      'Süt, yumurta ve sıvı yağı çırpıp sos hazırlayın.',
      'Tavaya yufkaları soslayarak serin, araya ıspanak ve peynir harcını yayın.',
      'Kısık ateşte iki tarafını da kızartın.',
    ],
    ingredients: [
      { name: 'Yufka', amount: '3 adet' },
      { name: 'Ispanak', amount: '300 g' },
      { name: 'Beyaz Peynir', amount: '150 g' },
      { name: 'Süt', amount: '1/2 su bardağı' },
      { name: 'Yumurta', amount: '1 adet' },
    ],
  },
  {
    title: 'Patatesli Yumurtalı Kavurma',
    description: 'Patates ve yumurta ile ekonomik ve hızlı akşam veya kahvaltı alternatifi.',
    category: 'Kahvaltı',
    prepMinutes: 10,
    cookMinutes: 15,
    servings: 2,
    difficulty: 'Kolay',
    instructions: [
      'Patatesleri küçük küpler halinde doğrayıp tavada kızartın.',
      'Soğan ve baharatları ekleyip 3 dakika çevirin.',
      'Üzerine yumurtaları kırıp kapağı kapalı şekilde pişirin.',
    ],
    ingredients: [
      { name: 'Patates', amount: '3 adet' },
      { name: 'Yumurta', amount: '2 adet' },
      { name: 'Soğan', amount: '1 adet', isOptional: true },
    ],
  },
];

export async function seedRecipes() {
  for (const recipe of RECIPES) {
    await prisma.recipe.upsert({
      where: { title: recipe.title },
      update: {
        description: recipe.description,
        category: recipe.category,
        prepMinutes: recipe.prepMinutes,
        cookMinutes: recipe.cookMinutes,
        servings: recipe.servings,
        difficulty: recipe.difficulty,
        instructions: recipe.instructions,
        ingredients: {
          deleteMany: {},
          create: recipe.ingredients.map((ing) => ({
            name: ing.name,
            normalizedName: normalizeIngredientKey(ing.name),
            amount: ing.amount ?? null,
            isOptional: ing.isOptional ?? false,
          })),
        },
      },
      create: {
        title: recipe.title,
        description: recipe.description,
        category: recipe.category,
        prepMinutes: recipe.prepMinutes,
        cookMinutes: recipe.cookMinutes,
        servings: recipe.servings,
        difficulty: recipe.difficulty,
        instructions: recipe.instructions,
        source: 'CATALOG',
        isSystem: true,
        ingredients: {
          create: recipe.ingredients.map((ing) => ({
            name: ing.name,
            normalizedName: normalizeIngredientKey(ing.name),
            amount: ing.amount ?? null,
            isOptional: ing.isOptional ?? false,
          })),
        },
      },
    });
  }
}

async function main() {
  await seedRecipes();
  console.log(`Seeded ${RECIPES.length} recipes successfully.`);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
