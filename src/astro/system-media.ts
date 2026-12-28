import type { Language } from './atlas-catalog'

export type SystemMedia = {
  src: string
  preview: string
  credit: string
  url: string
  kind: 'photo' | 'art'
  title: Record<Language, string>
  caption: Record<Language, string>
}

export const mediaLicenseUrl = 'https://creativecommons.org/licenses/by/4.0/'

const alphaPair: SystemMedia = {
  src: '/systems/potw1635a.jpg',
  preview: '/systems/potw1635a.jpg',
  credit: 'ESA/Hubble & NASA',
  url: 'https://esahubble.org/images/potw1635a/',
  kind: 'photo',
  title: { ru: 'Альфа Центавра A и B', en: 'Alpha Centauri A and B' },
  caption: {
    ru: 'Слева видна звезда A, справа — B. В этом кадре совмещены наблюдения «Хаббла» в видимом и ближнем инфракрасном свете.',
    en: 'Star A is on the left and B on the right. This Hubble image combines visible and near-infrared observations.',
  },
}

export const systemMedia = {
  a: alphaPair,
  b: alphaPair,
  proxima: {
    src: '/systems/potw1343a.jpg',
    preview: '/systems/potw1343a.jpg',
    credit: 'ESA/Hubble & NASA',
    url: 'https://esahubble.org/images/potw1343a/',
    kind: 'photo',
    title: { ru: 'Проксима Центавра', en: 'Proxima Centauri' },
    caption: {
      ru: 'Даже для «Хаббла» Проксима остаётся точкой света. Две другие звезды системы лежат за краем этого кадра.',
      en: 'Even Hubble sees Proxima as a point of light. The other two stars in the system lie outside this frame.',
    },
  },
  trappist: {
    src: '/systems/eso1805a.jpg',
    preview: '/systems/eso1805a-screen.jpg',
    credit: 'ESO/M. Kornmesser',
    url: 'https://www.eso.org/public/images/eso1805a/',
    kind: 'art',
    title: { ru: 'Планеты TRAPPIST-1', en: 'The planets of TRAPPIST-1' },
    caption: {
      ru: 'Слева светит красный карлик TRAPPIST-1. Художник показал несколько из семи планет системы и представил, как могут выглядеть их поверхности.',
      en: 'The red dwarf TRAPPIST-1 shines on the left. The artist imagines the surfaces of several of the seven planets in this system.',
    },
  },
  'proxima-b': {
    src: '/systems/eso1629e.jpg',
    preview: '/systems/eso1629e-screen.jpg',
    credit: 'ESO/M. Kornmesser',
    url: 'https://www.eso.org/public/images/eso1629e/',
    kind: 'art',
    title: { ru: 'Проксима b', en: 'Proxima b' },
    caption: {
      ru: 'Две светлые точки между Проксимой и планетой — Альфа Центавра A и B. Как на самом деле выглядит поверхность Проксимы b, пока неизвестно.',
      en: 'The two specks of light between Proxima and the planet are Alpha Centauri A and B. What the surface of Proxima b looks like remains unknown.',
    },
  },
} satisfies Record<string, SystemMedia>

export type SystemMediaKey = keyof typeof systemMedia
