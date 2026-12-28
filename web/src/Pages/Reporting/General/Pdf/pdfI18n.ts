import i18next, { i18n as I18n } from 'i18next';
import Backend from 'i18next-http-backend';
import { LanguageShortName } from '../../../../Enums/language.enum';

/** Every text of the PDFs: loaded first, so that drawing the charts does not wait for one. */
const NAMESPACES = [
  'report',
  'dashboard',
  'common',
  'actionList',
  'columnHeader',
  'formHeader',
  'homepage',
];

let english: Promise<I18n> | undefined;

/**
 * An English copy next to the app's own translations. Not i18next's cloneInstance: that shares the
 * language detector, which would save English as the user's language.
 */
const loadEnglish = async (): Promise<I18n> => {
  const instance = i18next.createInstance();
  await instance.use(Backend).init({
    lng: 'en',
    fallbackLng: 'en',
    ns: NAMESPACES,
    backend: {
      loadPath: '/locales/i18n/{{ns}}/{{lng}}.json',
      requestOptions: { cache: 'no-cache' },
    },
  });
  return instance;
};

/** The language of the PDF: the user's, but English for Sinhala, whose script jsPDF cannot draw. */
export const getPdfI18n = async (current: I18n): Promise<I18n> => {
  if (current.language !== LanguageShortName.SINHALA) {
    await current.loadNamespaces(NAMESPACES);
    return current;
  }
  if (!english) {
    english = loadEnglish().catch((error) => {
      english = undefined;
      throw error;
    });
  }
  return english;
};
