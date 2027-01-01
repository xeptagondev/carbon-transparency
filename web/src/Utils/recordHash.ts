import { Modal } from 'antd';
import i18n from 'i18next';
import './recordHash.scss';

/** Sent for a GHG inventory year or projection type that has no data yet. */
export const NEW_RECORD_HASH = 'NEW-RECORD';

// The backend answers 412 (Precondition Failed) when a record changed after this page loaded it
export const isRecordChangedError = (error: any): boolean => error?.status === 412;

/**
 * Tells the user that their save was stopped because the record changed since they opened it. The
 * page is left as it is, so the entries can still be read; "Reload" fetches the latest version and
 * discards them.
 */
export const showRecordChangedNotice = () => {
  Modal.confirm({
    className: 'record-changed-notice',
    icon: null,
    centered: true,
    title: i18n.t('common:recordChangedTitle'),
    content: i18n.t('common:recordChangedMessage'),
    okText: i18n.t('common:reload'),
    cancelText: i18n.t('common:close'),
    onOk: () => window.location.reload(),
  });
};

// A request that got no answer, or a server error, may still have saved the record
export const isSaveOutcomeUnknown = (error: any): boolean =>
  error?.statusText !== undefined && (!error.status || error.status >= 500);

/**
 * Tells the user that a new record may or may not have been saved. The entries stay on the form,
 * and saving again without looking could add the record twice.
 */
export const showSaveNotConfirmedNotice = () => {
  Modal.info({
    className: 'record-changed-notice',
    icon: null,
    centered: true,
    title: i18n.t('common:saveNotConfirmedTitle'),
    content: i18n.t('common:saveNotConfirmedMessage'),
    okText: i18n.t('common:close'),
  });
};

/**
 * Tells the user that the activity was saved but its KPI achievements, sent as a second request,
 * were not. It stays on screen after the form is left, until the user closes it.
 */
export const showAchievementsNotSavedNotice = () => {
  Modal.info({
    className: 'record-changed-notice',
    icon: null,
    centered: true,
    title: i18n.t('common:achievementsNotSavedTitle'),
    content: i18n.t('common:achievementsNotSavedMessage'),
    okText: i18n.t('common:close'),
  });
};
