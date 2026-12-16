/**
 * Меню еды кафе Croissant — по печатному меню «Menu 237x210» (цены в тенге).
 * Напитки живут отдельно, в drinks-data.ts.
 *
 * Фото лежат в apps/web/public/menu/food/. Если фото у блюда нет, на сайте показывается знак бренда.
 * Казахские названия пока совпадают с русскими — уточняются в админке.
 */
export type FoodItem = {
  name: string;
  price: number;
  /** Порция: «150 гр», «6 шт». */
  weight?: string;
  /** Путь к фото от корня сайта. */
  image?: string;
  /** «Любимое у гостей». */
  popular?: boolean;
};

export type FoodCategory = { ru: string; kk: string; items: FoodItem[] };

const img = (file: string) => `/menu/food/${file}.jpg`;

export const CROISSANT_FOOD: FoodCategory[] = [
  {
    ru: 'Круассаны',
    kk: 'Круассандар',
    items: [
      { name: 'Круассан с лососем', price: 2490, image: '/menu/food/croissant-salmon.jpg' },
      { name: 'Круассан с курицей', price: 1890, image: '/menu/food/croissant-chicken.jpg' },
      { name: 'Фри с сыром', price: 1990, image: img('fries-cheese'), popular: true },
      { name: 'Наггетсы', price: 1790, image: '/menu/food/nuggets.jpg' },
    ],
  },
  {
    ru: 'Завтраки',
    kk: 'Таңғы ас',
    items: [
      { name: 'Английский завтрак', price: 2990, image: img('english'), popular: true },
      { name: 'Американский завтрак', price: 2590, image: img('american') },
      { name: 'Завтрак хешбраун', price: 2590, image: img('hashbrown') },
      { name: 'Лёгкий завтрак', price: 2690, image: img('light-breakfast') },
      { name: 'Картофельные вафли с креветками', price: 2190, image: img('potato-waffles-shrimp') },
      { name: 'Шакшука', price: 2290, image: img('shakshuka'), popular: true },
      { name: 'Омлет с курицей', price: 2490, image: '/menu/food/omelet-chicken.jpg' },
      { name: 'Сырный омлет', price: 2290, image: '/menu/food/omelet-cheese.jpg' },
    ],
  },
  {
    ru: 'Сладкие завтраки',
    kk: 'Тәтті таңғы ас',
    items: [
      { name: 'Рисовая каша с манго', price: 1990, image: img('rice-porridge-mango') },
      { name: 'Овсяная каша с вишнёвым джемом', price: 1690, image: img('oatmeal-cherry') },
      { name: 'Классические сырники с манго пюре', price: 2490, image: img('syrniki-mango'), popular: true },
      { name: 'Мини сырники с вишнёвым джемом и сметаной', price: 2290, image: img('syrniki-mini-cherry') },
      { name: 'Сладкие вафли с мороженым', price: 2590, image: img('waffles-ice-cream') },
      { name: 'Гранола с манго пюре', price: 1990, image: img('granola-mango') },
    ],
  },
  {
    ru: 'Боулы',
    kk: 'Боулдар',
    items: [
      { name: 'Боул с лососем, рис', price: 2990, image: img('bowl-salmon') },
      { name: 'Боул с курицей, булгур', price: 2590, image: img('bowl-chicken') },
      { name: 'Боул с казы, булгур', price: 2990, image: '/menu/food/bowl-kazy.jpg' },
    ],
  },
  {
    ru: 'Салаты',
    kk: 'Салаттар',
    items: [
      { name: 'Греческий салат', price: 2690, image: '/menu/food/salad-greek.jpg' },
      { name: 'Салат с хрустящим баклажаном и страчателлой', price: 2590, image: '/menu/food/salad-eggplant.jpg' },
      { name: 'Зелёный салат с авокадо', price: 1890, image: '/menu/food/salad-avocado.jpg' },
      { name: 'Цезарь с курицей', price: 2390, image: '/menu/food/salad-caesar.jpg' },
    ],
  },
  {
    ru: 'Пасты',
    kk: 'Паста',
    items: [
      { name: 'Паста с курицей', price: 3590, image: img('pasta-chicken'), popular: true },
      { name: 'Паста с морепродуктами', price: 3990, image: '/menu/food/pasta-seafood.jpg' },
      { name: 'Спагетти с митболами', price: 3590, image: '/menu/food/spaghetti-meatballs.jpg' },
    ],
  },
  {
    ru: 'Супы',
    kk: 'Сорпалар',
    items: [
      { name: 'Рамен с курицей', price: 2890, image: '/menu/food/ramen-chicken.jpg' },
      { name: 'Том Ям с морепродуктами', price: 3590, image: '/menu/food/soup-tomyam.jpg' },
      { name: 'Домашняя куриная лапша', price: 1290, image: '/menu/food/soup-noodle.jpg' },
      { name: 'Пельмени домашние', price: 1890, image: '/menu/food/soup-dumplings.jpg' },
    ],
  },
  {
    ru: 'Основные блюда',
    kk: 'Негізгі тағамдар',
    items: [
      { name: 'Фаршированный перец с картофельным пюре', price: 2790, image: '/menu/food/stuffed-pepper.jpg' },
      { name: 'Медальоны с соусом демиглас', price: 3590, image: img('medallions') },
      { name: 'Стейк Рибай с тыквенным пюре', price: 7590, image: img('ribeye'), popular: true },
      { name: 'Стейк из сёмги со сливочно-грибным соусом', price: 5690, image: '/menu/food/salmon-steak.jpg' },
      { name: 'Бефстроганов со сливочным соусом и картофельным пюре', price: 3590, image: '/menu/food/beef-stroganoff.jpg' },
      { name: 'Куриный шницель в томатном соусе и сыром', price: 3290, image: '/menu/food/schnitzel-tomato.jpg' },
      { name: 'Рис с курицей', price: 2990, image: '/menu/food/rice-chicken.jpg' },
      { name: 'Куриный шницель с салатом цезарь', price: 2690, image: '/menu/food/schnitzel-caesar.jpg' },
      { name: 'Курица в соусе терияки', price: 2690, image: '/menu/food/chicken-teriyaki.jpg' },
      { name: 'Гуйру лагман', price: 2790, image: '/menu/food/lagman-guiru.jpg' },
      { name: 'Цомян лагман', price: 2790, image: '/menu/food/lagman-tsomyan.jpg' },
    ],
  },
  {
    ru: 'Пицца',
    kk: 'Пицца',
    items: [
      { name: 'Пицца пепперони', price: 2990, image: '/menu/food/pizza-pepperoni.jpg' },
      { name: 'Пицца 4 сезона', price: 3290, image: '/menu/food/pizza-4-seasons.jpg' },
      { name: 'Пицца болоньеза', price: 3590, image: '/menu/food/pizza-bolognese.jpg' },
      { name: 'Пицца курица с грибами', price: 2990, image: '/menu/food/pizza-chicken-mushroom.jpg' },
    ],
  },
  {
    ru: 'Роллы',
    kk: 'Роллдар',
    items: [
      { name: 'Филадельфия', price: 2890, image: '/menu/food/roll-philadelphia.jpg' },
      { name: 'Унаги темпура', price: 2690, image: '/menu/food/roll-unagi-tempura.jpg' },
      { name: 'Запечённый цезарь', price: 2690 },
      { name: 'Сяке темпура', price: 2690, image: '/menu/food/roll-sake-tempura.jpg' },
    ],
  },
  {
    ru: 'Бургеры',
    kk: 'Бургерлер',
    items: [
      { name: 'Мини бургер со сливочно-грибным соусом', price: 3790, image: '/menu/food/burger-mini.jpg' },
      { name: 'Сырный бургер с фри', price: 2990, image: '/menu/food/burger-cheese.jpg' },
    ],
  },
  {
    ru: 'Гарнир',
    kk: 'Гарнир',
    items: [
      { name: 'Рис', price: 790, weight: '150 гр' },
      { name: 'Картофельное пюре', price: 790, weight: '150 гр' },
      { name: 'Картофель фри', price: 990, weight: '180 гр' },
      { name: 'Тыквенное пюре', price: 290, weight: '150 гр' },
      { name: 'Булгур', price: 790, weight: '150 гр' },
      { name: 'Сосиски (говяжьи, куриные)', price: 600, weight: '1 шт' },
    ],
  },
  {
    ru: 'Соус',
    kk: 'Тұздық',
    items: [
      { name: 'Кетчуп', price: 290, weight: '60 гр' },
      { name: 'Сырный соус', price: 490, weight: '60 гр' },
      { name: 'Тар-тар соус', price: 290, weight: '60 гр' },
      { name: 'Вишнёвый джем', price: 490, weight: '60 гр' },
      { name: 'Манго пюре', price: 790, weight: '60 гр' },
    ],
  },
  {
    ru: 'Хлеб',
    kk: 'Нан',
    items: [
      { name: 'Белый батон', price: 590, weight: '6 шт' },
      { name: 'Чёрный батон', price: 690, weight: '6 шт' },
      { name: 'Тартин', price: 790, weight: '6 шт' },
      { name: 'Чиабатта', price: 790, weight: '6 шт' },
      { name: 'Ассорти хлеб', price: 1190, weight: '10 шт' },
    ],
  },
];

/** Ключ в таблице settings: замена еды на новое меню уже выполнена. */
export const FOOD_MENU_MARKER = 'food_menu_2026_12';

/** Ключ в таблице settings: копия старых категорий и блюд, удалённых при замене. */
export const FOOD_MENU_BACKUP = 'food_menu_backup_2026_12';
