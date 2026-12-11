import { useTranslation } from 'react-i18next';

/**
 * Form rule: at most two decimal places. For number inputs with step="any", where the browser
 * does not check the decimals.
 */
export const useTwoDecimalsRule = () => {
  const { t } = useTranslation(['actionForm']);

  return {
    validator(_: unknown, value: number | string | undefined) {
      const decimals = String(value ?? '').split('.')[1];
      if (!decimals || decimals.length <= 2) {
        return Promise.resolve();
      }
      return Promise.reject(new Error(String(t('actionForm:maxTwoDecimals'))));
    },
  };
};
