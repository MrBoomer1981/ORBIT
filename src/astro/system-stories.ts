import type { Language } from './atlas-catalog'

type Story = Record<Language, { intro: string; paragraphs: string[] }> & {
  sources: { title: string; url: string }[]
}

const alphaPair = {
  title: 'ESA/Hubble · Alpha Centauri A & B',
  url: 'https://esahubble.org/images/potw1635a/',
}
const triple = {
  title: 'Kervella et al. · A&A 598, L7 (2017)',
  url: 'https://doi.org/10.1051/0004-6361/201629930',
}
const proximaPlanets = {
  title: 'Suárez Mascareño et al. · A&A 700, A11 (2025)',
  url: 'https://doi.org/10.1051/0004-6361/202553728',
}
const trappistPlanets = {
  title: 'Agol et al. · PSJ 2, 1 (2021)',
  url: 'https://doi.org/10.3847/PSJ/abd022',
}
const resonance = {
  title: 'NASA · Kepler / K2 (2017)',
  url: 'https://science.nasa.gov/universe/exoplanets/astronomers-confirm-orbital-details-of-trappist-1h/',
}

// Keep corresponding paragraphs in the same order across languages.
export const systemStories: Record<string, Story> = {
  a: {
    ru: {
      intro: 'На южном небе Альфа Центавра кажется одной яркой точкой. В телескоп видны две звезды.',
      paragraphs: [
        'Более яркая из них, Альфа Центавра A, похожа на Солнце и немного крупнее него. Вместе со звездой B она обходит общий центр масс за 80 лет. Третья звезда, Проксима, так далеко от пары, что на один оборот у неё уходит около полумиллиона лет.',
        'В мае 2001 года в чилийской обсерватории Ла-Силья пять ночей наблюдали звезду A. Крошечные сдвиги линий в её спектре выдали колебания поверхности с периодом около семи минут.',
        'Так проявляют себя звуковые волны, которые проходят сквозь звезду. По их частотам астрономы изучают её внутреннее строение.',
      ],
    },
    en: {
      intro:
        'Alpha Centauri looks like a single bright point in the southern sky. A telescope reveals two stars.',
      paragraphs: [
        'Alpha Centauri A, the brighter of the two, resembles the Sun and is slightly larger. Stars A and B circle their common center of mass once every 80 years. Proxima, the third star, is so far from the pair that one circuit takes about half a million years.',
        'In May 2001 astronomers watched star A for five nights at La Silla Observatory in Chile. Tiny shifts in its spectral lines revealed a rise and fall of the surface roughly every seven minutes.',
        'Sound waves traveling through the star drive these oscillations. Their frequencies give astronomers a way to study the stellar interior.',
      ],
    },
    sources: [
      alphaPair,
      triple,
      { title: 'ESO · CORALIE (2001)', url: 'https://www.eso.org/public/news/eso0125/' },
    ],
  },
  b: {
    ru: {
      intro:
        'В яркой паре Альфы Центавра звезда B меньше и холоднее своей соседки. Её свет отливает оранжевым.',
      paragraphs: [
        'Даже при самом тесном сближении расстояние между звёздами A и B примерно в одиннадцать раз больше, чем от Земли до Солнца. В масштабе всей тройной системы это совсем немного. От Проксимы до пары свет идёт больше двух месяцев.',
        'Чтобы измерить диаметр звезды B, астрономы в обсерватории Параналь собрали её свет в двух точках на расстоянии 66 метров друг от друга. Когда лучи соединили, возник узор из светлых и тёмных полос.',
        'По контрасту полос удалось определить, под каким углом с Земли виден диск звезды. Зная расстояние до неё, астрономы вычислили её радиус.',
      ],
    },
    en: {
      intro: 'The smaller, cooler star in Alpha Centauri’s bright pair has an orange glow.',
      paragraphs: [
        'Even at their closest, stars A and B are about eleven times as far apart as Earth is from the Sun. On the scale of the whole triple system, that’s a small gap. Light takes over two months to reach the pair from Proxima.',
        'To measure the diameter of star B, astronomers at Paranal Observatory collected its light at two points 66 meters apart. Combining the beams produced a pattern of light and dark fringes.',
        'The contrast of those fringes revealed the angle the star’s disk spans in our sky. Knowing its distance, astronomers could then calculate its radius.',
      ],
    },
    sources: [
      alphaPair,
      triple,
      { title: 'ESO · VLTI (2003)', url: 'https://www.eso.org/public/news/eso0307/' },
      { title: 'ESO · VLT / AAT (2005)', url: 'https://www.eso.org/public/news/eso0542/' },
    ],
  },
  proxima: {
    ru: {
      intro: 'Ближайшая к Солнцу звезда так тускла, что с Земли её не увидеть без телескопа.',
      paragraphs: [
        'Проксима Центавра движется по небу почти в ту же сторону и с той же скоростью, что и яркая пара A и B. Целый век оставался открытым вопрос, удерживает ли их вместе гравитация.',
        'Не хватало точного измерения скорости Проксимы вдоль луча зрения. В 2016 году данные спектрографа HARPS помогли восстановить движение звёзд в пространстве. Оказалось, что Проксима движется относительно пары слишком медленно, чтобы покинуть систему.',
        'В движении самой Проксимы есть и куда более короткие ритмы. Из-за притяжения планет b и d скорость звезды едва заметно меняется. Эти колебания повторяются через считаные дни.',
      ],
    },
    en: {
      intro: 'The nearest star to the Sun is so faint that we need a telescope to see it from Earth.',
      paragraphs: [
        'Proxima Centauri drifts across the sky in almost the same direction and at almost the same rate as the bright pair A and B. For a century astronomers wondered whether gravity held all three together.',
        'The missing piece was a precise measure of Proxima’s speed along our line of sight. In 2016 data from the HARPS spectrograph helped astronomers trace the stars’ motion in space. Proxima was moving too slowly relative to the pair to escape.',
        'Much shorter rhythms show up in Proxima’s motion too. Two nearby planets, b and d, tug on the star over cycles lasting just days.',
      ],
    },
    sources: [
      { title: 'ESO · HARPS (2016)', url: 'https://www.eso.org/public/announcements/ann16089/' },
      triple,
      proximaPlanets,
    ],
  },
  'proxima-b': {
    ru: {
      intro:
        'Проксима b ближе к своей звезде, чем Меркурий к Солнцу, и всё же получает меньше света, чем Земля.',
      paragraphs: [
        'В 2016 году астрономы проекта Pale Red Dot заметили, что под действием планеты скорость Проксимы меняется примерно на скорость пешехода. Чтобы убедиться в этом, из наблюдений исключили время звёздных вспышек.',
        'Красный карлик светит так слабо, что даже здесь при подходящей атмосфере на поверхности могла бы сохраняться жидкая вода. Чтобы узнать, есть ли она на самом деле, одного знания орбиты недостаточно.',
      ],
    },
    en: {
      intro:
        'Proxima b lies closer to its star than Mercury does to the Sun, yet receives less starlight than Earth.',
      paragraphs: [
        'In 2016 the Pale Red Dot team found that the planet makes Proxima wobble at about walking speed. To check the signal, they set aside measurements taken during stellar flares.',
        'In the faint light of the red dwarf, liquid water could persist on the surface given a suitable atmosphere. The orbit’s place in the habitable zone alone cannot tell us whether any water is there.',
      ],
    },
    sources: [
      { title: 'ESO · Pale Red Dot (2016)', url: 'https://www.eso.org/public/news/eso1629/' },
      proximaPlanets,
    ],
  },
  'proxima-d': {
    ru: {
      intro:
        'Пока Проксима b делает один оборот вокруг звезды, её внутренняя соседка успевает сделать чуть больше двух.',
      paragraphs: [
        'Когда астрономы проверяли орбиту Проксимы b, в спектре звезды заметили ещё одно колебание. Его амплитуда составляла всего около 40 сантиметров в секунду. В 2025 году команда NIRPS подтвердила сигнал планеты d по данным нескольких приборов.',
        'По сдвигам линий в спектре мы видим лишь движение звезды к нам или от нас. Пока неизвестен наклон орбиты, так можно определить только нижнюю границу массы планеты.',
      ],
    },
    en: {
      intro:
        'In the time Proxima b takes to circle the star once, its inner neighbor completes just over two orbits.',
      paragraphs: [
        'While checking the orbit of Proxima b, astronomers noticed a second wobble in the star’s spectrum. Its amplitude was just 40 centimeters per second. In 2025 the NIRPS team confirmed the signal of planet d using data from several instruments.',
        'These measurements capture only the part of the star’s motion along our line of sight. Without the tilt of the orbit, they give only a lower limit on the planet’s mass.',
      ],
    },
    sources: [
      { title: 'ESO · ESPRESSO (2022)', url: 'https://www.eso.org/public/news/eso2202/' },
      proximaPlanets,
    ],
  },
  trappist: {
    ru: {
      intro:
        'Семь планет так тесно окружают этот красный карлик, что вся система поместилась бы внутри орбиты Меркурия.',
      paragraphs: [
        'С Земли мы видим эту систему почти с ребра. Каждая из семи планет проходит перед звездой и на время заслоняет часть её света. Такой проход называют транзитом.',
        'В 2016 году астрономы сообщили о первых трёх кандидатах в планеты. Звезда получила имя в честь чилийского телескопа TRAPPIST, который заметил эти провалы яркости. К февралю 2017 года наблюдения с Земли и с космического телескопа «Спитцер» позволили различить семь планет.',
        'Чем крупнее планета, тем сильнее меркнет звезда во время транзита. А если транзит начался чуть раньше или позже расчётного времени, по этому сдвигу можно судить о притяжении соседних планет.',
      ],
    },
    en: {
      intro:
        'Seven planets circle this red dwarf so closely that the whole system would fit inside Mercury’s orbit.',
      paragraphs: [
        'From Earth we see this system nearly edge-on. Each of the seven planets passes in front of the star, briefly blocking some of its light. Astronomers call this a transit.',
        'In 2016 astronomers reported three planet candidates. The star took its name from TRAPPIST, the telescope in Chile that spotted the dips in brightness. By February 2017, observations from the ground and the Spitzer Space Telescope had revealed seven planets.',
        'How much light each planet blocks gives us its size relative to the star. How early or late it arrives for a transit tells us how strongly its neighbors pull on it.',
      ],
    },
    sources: [
      {
        title: 'NASA · TRAPPIST-1 (2018)',
        url: 'https://science.nasa.gov/universe/exoplanets/10-things-all-about-trappist-1-2/',
      },
      trappistPlanets,
    ],
  },
  'trappist-b': {
    ru: {
      intro:
        'Узнать, как сильно нагрета дневная сторона TRAPPIST-1 b, помогло исчезновение планеты за звездой.',
      paragraphs: [
        'Сначала телескоп «Джеймс Уэбб» собрал инфракрасный свет звезды и планеты вместе. Когда звезда заслонила планету, яркость системы немного упала. Разница показала, сколько тепла излучала освещённая сторона планеты.',
        'На длине волны 15 микрометров такая яркость соответствует примерно 230 °C. Это оценка для дневной стороны. На ночной температура может быть совсем другой.',
      ],
    },
    en: {
      intro:
        'To take the temperature of the innermost planet’s dayside, astronomers waited for it to disappear behind the star.',
      paragraphs: [
        'The James Webb Space Telescope first collected infrared light from the star and planet together. When the star hid the planet, the system dimmed slightly. The difference revealed the heat coming from the planet’s sunlit side.',
        'At a wavelength of 15 micrometers, that brightness corresponds to about 230 °C. The estimate applies to the dayside. Temperatures on the night side could be quite different.',
      ],
    },
    sources: [
      {
        title: 'NASA · Webb / MIRI (2023)',
        url: 'https://science.nasa.gov/universe/exoplanets/webb-measures-the-temperature-of-a-trappist-1-exoplanet/',
      },
    ],
  },
  'trappist-c': {
    ru: {
      intro: 'На орбите второй планеты свет её звезды чуть интенсивнее, чем солнечный свет у Венеры.',
      paragraphs: [
        'Астрономы проверили, окружает ли TRAPPIST-1 c такая же плотная атмосфера из углекислого газа, как у Венеры. Этот газ поглощает часть инфракрасного излучения, и на длине волны 15 микрометров планета выглядела бы тусклее.',
        '«Джеймс Уэбб» увидел больше света, чем предсказывала такая модель. Измерение допускает и разреженную атмосферу, и голую каменистую поверхность.',
      ],
    },
    en: {
      intro:
        'Starlight at the orbit of the second planet is a little more intense than sunlight at Venus.',
      paragraphs: [
        'Astronomers tested whether TRAPPIST-1 c has a thick carbon dioxide atmosphere like Venus. This gas absorbs infrared radiation, which would make the planet look dimmer at a wavelength of 15 micrometers.',
        'Webb saw more light than that model predicted. Both a thin atmosphere and an exposed rocky surface were consistent with the measurement.',
      ],
    },
    sources: [
      {
        title: 'NASA · Webb / MIRI (2023)',
        url: 'https://science.nasa.gov/missions/webb/webb-rules-out-thick-carbon-dioxide-atmosphere-for-rocky-exoplanet/',
      },
    ],
  },
  'trappist-d': {
    ru: {
      intro:
        'Когда третья планета проходит перед звездой, свет у края её диска даёт шанс разглядеть следы атмосферы.',
      paragraphs: [
        'Молекулы газа поглощают свет на определённых длинах волн. В 2025 году астрономы сообщили, что в наблюдениях телескопа «Джеймс Уэбб» не нашли следов водяного пара, метана или углекислого газа у TRAPPIST-1 d.',
        'У планеты может совсем не быть атмосферы. Похожий спектр получился бы и при очень разреженном газе или плотных облаках высоко над поверхностью.',
      ],
    },
    en: {
      intro:
        'As the third planet crosses its star, light skimming the planet’s edge can carry traces of an atmosphere.',
      paragraphs: [
        'Gas molecules absorb light at specific wavelengths. In 2025 astronomers reported finding no traces of water vapor, methane or carbon dioxide in Webb observations of TRAPPIST-1 d.',
        'The planet could be airless. A very thin atmosphere or a thick layer of high clouds could also produce a spectrum like this.',
      ],
    },
    sources: [
      {
        title: 'NASA · Webb / NIRSpec (2025)',
        url: 'https://science.nasa.gov/missions/webb/webb-narrows-atmospheric-possibilities-for-earth-sized-exoplanet-trappist-1-d/',
      },
    ],
  },
  'trappist-e': {
    ru: {
      intro:
        'Четвёртая планета чуть меньше Земли и лежит в зоне обитаемости. Искать следы атмосферы мешает сама звезда.',
      paragraphs: [
        'На красном карлике появляются тёмные пятна и вспыхивают яркие области. Они меняют спектр света, который доходит до телескопа во время транзита. Такие изменения легко принять за следы газа у планеты.',
        'В 2025 году астрономы сравнили четыре транзита TRAPPIST-1 e. Им удалось исключить плотную водородную оболочку. Вопрос о том, есть ли у планеты более тонкая атмосфера, остался открытым.',
      ],
    },
    en: {
      intro:
        'Slightly smaller than Earth, planet e orbits in the habitable zone. Its own star complicates the search for air.',
      paragraphs: [
        'Dark spots and bright flares on the red dwarf change the spectrum of light reaching the telescope during a transit. Those changes can mimic signs of gas around the planet.',
        'In 2025 astronomers compared four transits of TRAPPIST-1 e. They ruled out a thick envelope of hydrogen. Those observations alone could not distinguish a thinner atmosphere from no atmosphere at all.',
      ],
    },
    sources: [
      {
        title: 'NASA · Webb / NIRSpec (2025)',
        url: 'https://science.nasa.gov/missions/webb/nasa-webb-looks-at-earth-sized-habitable-zone-exoplanet-trappist-1-e/',
      },
      {
        title: 'NASA · Webb / TRAPPIST-1 (2025)',
        url: 'https://science.nasa.gov/mission/webb/science-overview/science-explainers/what-is-webb-revealing-about-the-trappist-1-system/',
      },
    ],
  },
  'trappist-f': {
    ru: {
      intro:
        'Пятая планета почти совпадает с Землёй по массе и размеру. Её год длится чуть больше земной недели.',
      paragraphs: [
        'За четыре оборота TRAPPIST-1 f её внутренняя соседка e успевает сделать примерно шесть, а внешняя g — около трёх. Поэтому планеты регулярно сближаются в похожих точках своих орбит.',
        'При каждом сближении планеты немного меняют скорость друг друга. По сдвигам во времени транзитов астрономы рассчитали массы планет, в том числе и самой TRAPPIST-1 f.',
      ],
    },
    en: {
      intro:
        'The fifth planet comes close to Earth in both mass and size. Its year lasts just over a week on Earth.',
      paragraphs: [
        'For every four trips TRAPPIST-1 f makes around the star, its inner neighbor e makes about six and its outer neighbor g about three. That brings the planets close together at similar points along their orbits.',
        'At each encounter the planets alter one another’s speeds a little. Astronomers used the resulting shifts in transit times to work out the planets’ masses, including that of TRAPPIST-1 f.',
      ],
    },
    sources: [trappistPlanets, resonance],
  },
  'trappist-g': {
    ru: {
      intro:
        'У шестой планеты самый большой радиус в этой семёрке, а сила тяжести у поверхности почти такая же, как на Земле.',
      paragraphs: [
        'По оценкам астрономов, TRAPPIST-1 g примерно на треть массивнее Земли. Если бы радиусы двух планет совпадали, предметы на TRAPPIST-1 g весили бы на треть больше.',
        'Но поверхность этой планеты дальше от центра. С расстоянием притяжение слабеет, и оба эффекта почти уравновешивают друг друга. Это расчёт по массе и радиусу, которые удалось определить по транзитам.',
      ],
    },
    en: {
      intro:
        'The sixth planet has the largest measured radius of the seven, yet its surface gravity is close to Earth’s.',
      paragraphs: [
        'Astronomers estimate that TRAPPIST-1 g has about a third more mass than Earth. At Earth’s radius, that much mass would pull on objects at the surface about a third more strongly.',
        'But the surface lies farther from the center. Gravity weakens with distance, and the two effects nearly balance. This estimate comes from the mass and radius inferred from transits.',
      ],
    },
    sources: [trappistPlanets],
  },
  'trappist-h': {
    ru: {
      intro:
        'Сколько длится год на самой далёкой из семи планет, подсказал ритм движения остальных шести.',
      paragraphs: [
        'Астрономы заметили, что за несколько оборотов одной планеты её соседки делают почти целое число оборотов. Продолжив эту цепочку до TRAPPIST-1 h, они получили шесть возможных значений периода. По прежним наблюдениям удалось исключить пять.',
        'Оставалось проверить, появляется ли планета перед звездой примерно каждые девятнадцать дней. В 2017 году телескоп «Кеплер» передал данные, в которых астрономы нашли транзиты именно с таким интервалом.',
      ],
    },
    en: {
      intro:
        'The rhythm of the six inner planets gave astronomers a way to predict the length of a year on the seventh.',
      paragraphs: [
        'A pattern links the rates at which neighboring planets orbit the star. Extending that pattern to TRAPPIST-1 h gave astronomers six possible orbital periods. Earlier observations ruled out five of them.',
        'Would the planet cross its star roughly every nineteen days? In 2017 astronomers found transits at just that interval in data from the Kepler space telescope.',
      ],
    },
    sources: [resonance],
  },
}
