import { useTranslation } from 'react-i18next';
import './actionForm.scss';
import { Row, Col, Input, Button, Form, Select, message, Spin, Tooltip } from 'antd';
import { DeleteOutlined, PlusCircleOutlined } from '@ant-design/icons';
import { useEffect, useState } from 'react';
import LayoutTable from '../../../Components/common/Table/layout.table';
import {
  InstrumentType,
  ActionStatus,
  Action,
  ActionType,
  ConSDGs,
} from '../../../Enums/action.enum';
import { useNavigate, useParams } from 'react-router-dom';
import { useConnection } from '../../../Context/ConnectionContext/connectionContext';
import UploadFileGrid from '../../../Components/Upload/uploadFiles';
import EntityIdCard from '../../../Components/EntityIdCard/entityIdCard';
import { CreatedKpiData, NewKpiData } from '../../../Definitions/kpiDefinitions';
import { kpiDetailsFromApi, kpiDetailsPayload, parseKpiInput } from '../../../Utils/kpiDetails';
import { ProgrammeData } from '../../../Definitions/programmeDefinitions';
import { FormLoadProps } from '../../../Definitions/InterfacesAndType/formInterface';
import {
  delay,
  doesUserHaveValidatePermission,
  getFormTitle,
  getRounded,
  isGasFlowCheck,
} from '../../../Utils/utilServices';
import { getValidationRules } from '../../../Utils/validationRules';
import { ActivityData } from '../../../Definitions/activityDefinitions';
import { SupportData } from '../../../Definitions/supportDefinitions';
import { getActivityTableColumns } from '../../../Definitions/columns/activityColumns';
import { getSupportTableColumns } from '../../../Definitions/columns/supportColumns';
import { getProgrammeTableColumns } from '../../../Definitions/columns/programmeColumns';
import { useAbilityContext } from '../../../Casl/Can';
import { ActionEntity } from '../../../Entities/action';
import UpdatesTimeline from '../../../Components/UpdateTimeline/updates';
import { useUserContext } from '../../../Context/UserInformationContext/userInformationContext';
import { getSectorSelectOptions } from '../../../Enums/sector.enum';
import { NewKpi } from '../../../Components/KPI/newKpi';
import { ViewKpi } from '../../../Components/KPI/viewKpi';
import { EditKpi } from '../../../Components/KPI/editKpi';
import { KPIAction } from '../../../Enums/shared.enum';
import { Role } from '../../../Enums/role.enum';
import ConfirmPopup from '../../../Components/Popups/Confirmation/confirmPopup';
import {
  attachTableHeaderBps,
  halfColumnBps,
  quarterColumnBps,
  shortButtonBps,
} from '../../../Definitions/breakpoints/breakpoints';
import { displayErrorMessage } from '../../../Utils/errorMessageHandler';
import InfoKpi from '../../../Components/KPI/InfoKpi';
import { useReferenceOptions } from '../../../Utils/useReferenceOptions';
import { useTwoDecimalsRule } from '../../../Utils/useTwoDecimalsRule';
import OtherSpecify from '../../../Components/OtherSpecify/otherSpecify';
import { ReferenceDataList } from '../../../Enums/referenceData.enum';
import {
  INFORMATION_NOT_AVAILABLE,
  isYearNotAvailable,
  keepInformationNotAvailableExclusive,
  yearToFormValue,
  yearToPayload,
} from '../../../Utils/informationNotAvailable';
import {
  DEFAULT_ACTION_EXCHANGE_RATE,
  calculateInvestmentNeeds,
  formatInvestmentAmount,
  investmentNeedsToFormValue,
  investmentNeedsToPayload,
  investmentNeedsWithinLimit,
} from '../../../Utils/actionInvestmentNeeds';
import {
  isRecordChangedError,
  isSaveOutcomeUnknown,
  showRecordChangedNotice,
  showSaveNotConfirmedNotice,
} from '../../../Utils/recordHash';

const { Option } = Select;
const { TextArea } = Input;

// The backend answers 409 (Conflict) only when the NDC reference is already used by another
// action ("action.ndcReferenceAlreadyUsed"), so this works whatever the user's language.
const isNdcReferenceInUseError = (error: any): boolean => error?.status === 409;

const gutterSize = 30;
const inputFontSize = '13px';

const actionForm: React.FC<FormLoadProps> = ({ method }) => {
  const [form] = Form.useForm();
  const { t } = useTranslation([
    'actionForm',
    'detachPopup',
    'entityAction',
    'formHeader',
    'error',
    'common',
  ]);

  const isView: boolean = method === 'view' ? true : false;
  const formTitle = getFormTitle('Action', method);

  const navigate = useNavigate();
  const { get, post, put, delete: del } = useConnection();
  const natAnchorOptions = useReferenceOptions(ReferenceDataList.NATIONAL_STRATEGY_ANCHOR);
  const ndcReferenceOptions = useReferenceOptions(ReferenceDataList.NDC_REFERENCE);
  const institutionResponsibleOptions = useReferenceOptions(
    ReferenceDataList.INSTITUTION_RESPONSIBLE
  );
  const subSectorOptions = useReferenceOptions(ReferenceDataList.SUB_SECTOR);
  const policyReferenceOptions = useReferenceOptions(ReferenceDataList.POLICY_REFERENCE);
  const natImplementorOptions = useReferenceOptions(ReferenceDataList.NATIONAL_IMPLEMENTING_ENTITY);
  const intImplementorOptions = useReferenceOptions(
    ReferenceDataList.INTERNATIONAL_IMPLEMENTING_ENTITY
  );
  const ability = useAbilityContext();
  const { userInfoState, isValidationAllowed, setIsValidationAllowed } = useUserContext();
  const { entId } = useParams();

  // Form Validation Rules

  const validation = getValidationRules(method);

  const targetYearAfterStartYear = ({
    getFieldValue,
  }: {
    getFieldValue: (name: string) => unknown;
  }) => ({
    validator(_: unknown, value: number | string | undefined) {
      const startYear = getFieldValue('startYear');
      if (
        !value ||
        isYearNotAvailable(value) ||
        isYearNotAvailable(startYear) ||
        Number(value) >= Number(startYear)
      ) {
        return Promise.resolve();
      }
      return Promise.reject(new Error(String(t('formHeader:targetYearBeforeStartYear'))));
    },
  });

  // TRAN-273: NDC investment needs validation

  const nonNegativeAmount = {
    validator(_: unknown, value: number | string | undefined) {
      if (value === undefined || value === null || value === '' || Number(value) >= 0) {
        return Promise.resolve();
      }
      return Promise.reject(new Error(String(t('actionForm:amountNonNegative'))));
    },
  };

  const positiveExchangeRate = {
    validator(_: unknown, value: number | string | undefined) {
      if (value === undefined || value === null || value === '' || Number(value) > 0) {
        return Promise.resolve();
      }
      return Promise.reject(new Error(String(t('actionForm:exchangeRatePositive'))));
    },
  };

  const conditionalityRange = {
    validator(_: unknown, value: number | string | undefined) {
      if (
        value === undefined ||
        value === null ||
        value === '' ||
        (Number(value) >= 0 && Number(value) <= 100)
      ) {
        return Promise.resolve();
      }
      return Promise.reject(new Error(String(t('actionForm:conditionalityRange'))));
    },
  };

  // TRAN-273: a toast naming the required fields that were submitted empty

  const requiredFieldLabels: Record<string, string> = {
    type: 'actionForm:typeActionHeader',
    ndcReference: 'formHeader:ndcReferenceTitle',
    title: 'actionForm:actionTitle',
    description: 'actionForm:actionDescTitle',
    objective: 'actionForm:actionObjectivesTitle',
    instrumentType: 'formHeader:instrumentTypeHeader',
    status: 'actionForm:actionStatusTitle',
    institutionResponsible: 'formHeader:institutionResponsibleTitle',
    sector: 'formHeader:sectorsAffectedHeader',
    startYear: 'formHeader:startYearTitle',
    targetYear: 'formHeader:targetYearTitle',
    natAnchor: 'formHeader:natAnchorTitle',
    policyReference: 'formHeader:policyReferenceTitle',
    contributionToSdgs: 'formHeader:contributionToSdgsTitle',
    nsdpReference: 'formHeader:nsdpReferenceTitle',
    exchangeRate: 'actionForm:exchangeRateUsdVuvTitle',
    estimatedInvestmentNeedsUsd: 'actionForm:estInvestmentNeedsUsdTitle',
    conditionality: 'actionForm:conditionalityTitle',
  };

  const handleSubmitFailed = ({
    errorFields,
  }: {
    errorFields: { name: (string | number)[]; errors: string[] }[];
  }) => {
    const emptyFields = errorFields
      .filter((field) => field.errors.includes(validation.required.message))
      .map((field) => {
        const labelKey = requiredFieldLabels[String(field.name[0])];
        return labelKey ? String(t(labelKey)) : undefined;
      })
      .filter((label): label is string => !!label);

    if (emptyFields.length > 0) {
      displayErrorMessage(
        {},
        String(t('actionForm:requiredFieldsEmpty', { fields: emptyFields.join(', ') }))
      );
    }
  };

  // The amounts entered, and the VUV amounts calculated from them, must fit in the stored columns.
  // Checked on the investment needs (USD) and on the exchange rate, as either can be the cause.
  const withinAmountLimit = ({ getFieldValue }: { getFieldValue: (name: string) => unknown }) => ({
    validator() {
      if (
        investmentNeedsWithinLimit(
          getFieldValue('estimatedInvestmentNeedsUsd'),
          getFieldValue('conditionality'),
          getFieldValue('exchangeRate')
        )
      ) {
        return Promise.resolve();
      }
      return Promise.reject(new Error(String(t('actionForm:investmentNeedsTooLarge'))));
    },
  });

  // Amounts and percentages are stored with two decimals (numeric(15,2) / numeric(5,2))
  const maxTwoDecimals = useTwoDecimalsRule();

  const blockNonNumericKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === '-' || e.key === 'e' || e.key === '+') {
      e.preventDefault();
    }
  };

  // Entity Validation Status

  const [isValidated, setIsValidated] = useState<boolean>(false);

  // Form General State

  const [uploadedFiles, setUploadedFiles] = useState<
    { key: string; title: string; data: string }[]
  >([]);
  const [storedFiles, setStoredFiles] = useState<{ key: string; title: string; url: string }[]>([]);
  const [filesToRemove, setFilesToRemove] = useState<string[]>([]);

  const [isSaveButtonDisabled, setIsSaveButtonDisabled] = useState(true);

  const [isGasFlow, setIsGasFlow] = useState<boolean>(false);

  // First Render Check

  const [isFirstRenderDone, setIsFirstRenderDone] = useState<boolean>(false);

  // Spinner For Form Submit

  const [waitingForBE, setWaitingForBE] = useState<boolean>(false);
  const [waitingForValidation, setWaitingForValidation] = useState<boolean>(false);

  // Server message for an NDC reference already used by another action, shown on the field
  const [ndcReferenceError, setNdcReferenceError] = useState<string | undefined>(undefined);
  // Identifies the version of the record this page loaded; a save sends it back
  const [recordHash, setRecordHash] = useState<string>();

  // Programme state

  const [programData, setProgramData] = useState<ProgrammeData[]>([]);
  const [currentPage, setCurrentPage] = useState<any>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Activity state

  const [activityData, setActivityData] = useState<ActivityData[]>([]);
  const [activityCurrentPage, setActivityCurrentPage] = useState<any>(1);
  const [activityPageSize, setActivityPageSize] = useState<number>(10);

  // Support state

  const [supportData, setSupportData] = useState<SupportData[]>([]);
  const [supportCurrentPage, setSupportCurrentPage] = useState<any>(1);
  const [supportPageSize, setSupportPageSize] = useState<number>(10);

  // Popup Definition

  const [openDeletePopup, setOpenDeletePopup] = useState<boolean>(false);

  // KPI State

  const [kpiCounter, setKpiCounter] = useState<number>(0);
  const [createdKpiList, setCreatedKpiList] = useState<CreatedKpiData[]>([]);
  const [newKpiList, setNewKpiList] = useState<NewKpiData[]>([]);
  const [handleKPI, setHandleKPI] = useState<boolean>(false);

  // Initialization Logic

  const availableSectors: string[] = [];
  const userSectors = userInfoState?.userSectors ?? [];
  const yearsList: number[] = [];

  for (let year = 2013; year <= 2049; year++) {
    yearsList.push(year);
  }

  if (userInfoState?.userRole === Role.Root || userInfoState?.userRole === Role.Admin) {
    getSectorSelectOptions().map((sector) => availableSectors.push(sector));
  } else {
    userSectors.map((sector) => availableSectors.push(sector));
  }

  // Programme Column Definition

  const progTableColumns = getProgrammeTableColumns();

  // Activity Column Definition

  const activityTableColumns = getActivityTableColumns();

  // Support Column Definition

  const supportTableColumns = getSupportTableColumns();

  // Form Submit

  const handleSubmit = async (payload: any) => {
    let saved = false;
    try {
      setWaitingForBE(true);

      for (const key in payload) {
        if (key.startsWith('kpi_')) {
          delete payload[key];
        }
      }

      if ('startYear' in payload) {
        payload.startYear = yearToPayload(payload.startYear);
      }

      if ('targetYear' in payload) {
        payload.targetYear = yearToPayload(payload.targetYear);
      }

      // TRAN-273: the calculated values are worked out again on the server
      payload.exchangeRate = investmentNeedsToPayload(payload.exchangeRate);
      payload.estimatedInvestmentNeedsUsd = investmentNeedsToPayload(
        payload.estimatedInvestmentNeedsUsd
      );
      payload.conditionality = investmentNeedsToPayload(payload.conditionality);
      payload.internationalSource = payload.internationalSource?.trim() || null;

      if (uploadedFiles.length > 0) {
        if (method === 'create') {
          payload.documents = [];
          uploadedFiles.forEach((file) => {
            payload.documents.push({ title: file.title, data: file.data });
          });
        } else if (method === 'update') {
          payload.newDocuments = [];
          uploadedFiles.forEach((file) => {
            payload.newDocuments.push({ title: file.title, data: file.data });
          });
        }
      }

      if (filesToRemove.length > 0) {
        payload.removedDocuments = [];
        filesToRemove.forEach((removedFileKey) => {
          payload.removedDocuments.push(
            storedFiles.find((file) => file.key === removedFileKey)?.url
          );
        });
      }

      if (method === 'create' && newKpiList.length > 0) {
        payload.kpis = [];
        newKpiList.forEach((kpi) => {
          payload.kpis.push({
            name: kpi.name,
            kpiUnit: kpi.unit,
            creatorType: 'action',
            expected: kpi.expected,
            ...kpiDetailsPayload(kpi),
          });
        });
      } else if (method === 'update' && handleKPI) {
        payload.kpis = [];
        newKpiList.forEach((kpi) => {
          payload.kpis.push({
            name: kpi.name,
            kpiUnit: kpi.unit,
            creatorType: 'action',
            expected: kpi.expected,
            ...kpiDetailsPayload(kpi),
            kpiAction: KPIAction.CREATED,
          });
        });
        createdKpiList.forEach((kpi) => {
          payload.kpis.push({
            kpiId: kpi.id,
            kpiUnit: kpi.unit,
            name: kpi.name,
            creatorType: 'action',
            expected: kpi.expected,
            ...kpiDetailsPayload(kpi),
            kpiAction: kpi.kpiAction,
          });
        });
      }

      if (programData.length > 0 && method === 'create') {
        payload.linkedProgrammes = [];
        programData.forEach((program) => {
          payload.linkedProgrammes.push(program.programmeId);
        });
      }

      let response: any;

      if (method === 'create') {
        response = await post('national/actions/add', payload);
      } else if (entId && method === 'update') {
        payload.actionId = entId;
        payload.recordHash = recordHash;
        response = await put('national/actions/update', payload);
      }

      const successMsg =
        method === 'create' ? t('actionCreationSuccess') : t('actionUpdateSuccess');

      if (response.status === 200 || response.status === 201) {
        message.open({
          type: 'success',
          content: successMsg,
          duration: 3,
          style: { textAlign: 'right', marginRight: 15, marginTop: 10 },
        });
        saved = true;
      }
    } catch (error: any) {
      // Stay on the form so the entered data is kept; the user fixes it and saves again.
      if (isRecordChangedError(error)) {
        showRecordChangedNotice();
      } else if (method === 'create' && isSaveOutcomeUnknown(error)) {
        showSaveNotConfirmedNotice();
      } else {
        displayErrorMessage(error);
      }
      if (isNdcReferenceInUseError(error)) {
        setNdcReferenceError(String(error.message));
      }
    } finally {
      setWaitingForBE(false);
      if (saved) {
        navigate('/actions');
      }
    }
  };

  // The form fields are re-mounted after the spinner, so the field error is set once they are back.
  useEffect(() => {
    if (!waitingForBE && ndcReferenceError) {
      form.setFields([{ name: 'ndcReference', errors: [ndcReferenceError] }]);
      form.scrollToField('ndcReference', { behavior: 'smooth', block: 'center' });
      setNdcReferenceError(undefined);
    }
  }, [waitingForBE, ndcReferenceError]);

  // Entity Validate

  const validateEntity = async () => {
    try {
      setWaitingForValidation(true);

      if (entId) {
        const payload = {
          entityId: entId,
          validateStatus: !isValidated,
          recordHash,
        };
        const response: any = await post('national/actions/validateStatus', payload);

        if (response.status === 200 || response.status === 201) {
          message.open({
            type: 'success',
            content: isValidated ? t('actionUnvalidateSuccess') : t('actionValidateSuccess'),
            duration: 3,
            style: { textAlign: 'right', marginRight: 15, marginTop: 10 },
          });

          navigate('/actions');
        }
      }
    } catch (error: any) {
      if (isRecordChangedError(error)) {
        showRecordChangedNotice();
      } else if (error?.status) {
        if (error.status === 403) {
          setIsValidationAllowed(await doesUserHaveValidatePermission(get));
        }
        displayErrorMessage(error);
      } else {
        displayErrorMessage(error, `${entId} Validation Failed`);
      }
    } finally {
      setWaitingForValidation(false);
    }
  };

  // Entity Delete

  const deleteClicked = () => {
    if (activityData.length > 0 || programData.length > 0) {
      message.open({
        type: 'error',
        content: t('error:actionDeletePrevented'),
        duration: 3,
        style: { textAlign: 'right', marginRight: 15, marginTop: 10 },
      });
    } else {
      setOpenDeletePopup(true);
    }
  };

  const deleteEntity = async () => {
    try {
      setWaitingForBE(true);
      await delay(1000);

      if (entId) {
        const payload = {
          entityId: entId,
        };
        const response: any = await del('national/actions/delete', payload);

        if (response.status === 200 || response.status === 201) {
          message.open({
            type: 'success',
            content: t('actionDeleteSuccess'),
            duration: 3,
            style: { textAlign: 'right', marginRight: 15, marginTop: 10 },
          });

          navigate('/actions');
        }
      }
    } catch (error: any) {
      if (error?.message) {
        displayErrorMessage(error);
      } else {
        displayErrorMessage(error, `${entId} Delete Failed`);
      }
    } finally {
      setWaitingForBE(false);
    }
  };

  // KPI handler Functions

  const createKPI = () => {
    const newItem: NewKpiData = {
      index: kpiCounter,
      name: '',
      unit: '',
      achieved: undefined,
      expected: 0,
    };
    setKpiCounter((prevCount) => prevCount + 1);
    setNewKpiList((prevList) => [...prevList, newItem]);
    setHandleKPI(true);
    setIsSaveButtonDisabled(false);
  };

  const removeKPI = (kpiIndex: number, inWhich: 'created' | 'new') => {
    if (inWhich === 'new') {
      setNewKpiList(newKpiList.filter((obj) => obj.index !== kpiIndex));
      if (method === 'update') {
        setIsSaveButtonDisabled(false);
      }
    } else {
      setCreatedKpiList(createdKpiList.filter((obj) => obj.index !== kpiIndex));
      setIsSaveButtonDisabled(false);
    }
    const updatedValues = {
      [`kpi_name_${kpiIndex}`]: undefined,
      [`kpi_other_${kpiIndex}`]: undefined,
      [`kpi_unit_${kpiIndex}`]: undefined,
      [`kpi_exp_${kpiIndex}`]: undefined,
      [`kpi_type_${kpiIndex}`]: undefined,
      [`kpi_base_${kpiIndex}`]: undefined,
      [`kpi_desc_${kpiIndex}`]: undefined,
    };
    form.setFieldsValue(updatedValues);
  };

  const updateKPI = (
    index: number,
    property: keyof NewKpiData,
    value: any,
    inWhich: 'created' | 'new'
  ): void => {
    if (inWhich === 'new') {
      setNewKpiList((prevKpiList) => {
        const updatedKpiList = prevKpiList.map((kpi) => {
          if (kpi.index === index) {
            return { ...kpi, [property]: parseKpiInput(property, value) };
          }
          return kpi;
        });
        return updatedKpiList;
      });
    } else {
      setCreatedKpiList((prevKpiList) => {
        const updatedKpiList = prevKpiList.map((kpi) => {
          if (kpi.index === index) {
            kpi.kpiAction = KPIAction.UPDATED;
            return {
              ...kpi,
              [property]: parseKpiInput(property, value),
            };
          }
          return kpi;
        });
        return updatedKpiList;
      });
    }
  };

  // Programme Table Behaviour

  const handleTableChange = (pagination: any) => {
    setCurrentPage(pagination.current);
    setPageSize(pagination.pageSize);
  };

  // Activity Table Behaviour

  const handleActivityTableChange = (pagination: any) => {
    setActivityCurrentPage(pagination.current);
    setActivityPageSize(pagination.pageSize);
  };

  // Support Table Behaviour

  const handleSupportTableChange = (pagination: any) => {
    setSupportCurrentPage(pagination.current);
    setSupportPageSize(pagination.pageSize);
  };

  // Save Button Enable when form value change

  const handleValuesChange = () => {
    setIsSaveButtonDisabled(false);
  };

  // DB Queries

  const fetchActionData = async () => {
    if (method !== 'create' && entId) {
      try {
        const response: any = await get(`national/actions/${entId}`);
        if (response.status === 200 || response.status === 201) {
          const entityData: any = response.data;

          // Populating Action owned data fields
          form.setFieldsValue({
            title: entityData.title,
            description: entityData.description,
            objective: entityData.objective,
            type: entityData.type,
            sector: entityData.sector,
            instrumentType: entityData.instrumentType,
            status: entityData.status,
            startYear: yearToFormValue(entityData.startYear),
            natAnchor: entityData.natAnchor,
            natAnchorOther: entityData.natAnchorOther ?? undefined,
            ndcReference: entityData.ndcReference,
            institutionResponsible: entityData.institutionResponsible,
            institutionResponsibleOther: entityData.institutionResponsibleOther ?? undefined,
            subSector: entityData.subSector ?? undefined,
            targetYear: yearToFormValue(entityData.targetYear),
            policyReference: entityData.policyReference,
            policyReferenceOther: entityData.policyReferenceOther ?? undefined,
            nsdpReference: entityData.nsdpReference,
            contributionToSdgs: entityData.contributionToSdgs,
            exchangeRate: investmentNeedsToFormValue(entityData.exchangeRate),
            estimatedInvestmentNeedsUsd: investmentNeedsToFormValue(
              entityData.estimatedInvestmentNeedsUsd
            ),
            conditionality: investmentNeedsToFormValue(entityData.conditionality),
            internationalSource: entityData.internationalSource ?? undefined,
          });

          setIsValidated(entityData.validated ?? false);
          setRecordHash(entityData.recordHash);

          // Setting flow condition

          setIsGasFlow(isGasFlowCheck(entityData.type));

          //Document Handling

          if (entityData.documents?.length > 0) {
            const tempFiles: { key: string; title: string; url: string }[] = [];
            entityData.documents.forEach((document: any) => {
              tempFiles.push({
                key: document.createdTime,
                title: document.title,
                url: document.url,
              });
            });
            setStoredFiles(tempFiles);
          }

          // Populating Migrated Fields (Will be overwritten when attachments change)

          form.setFieldsValue({
            ghgsAffected: entityData.migratedData?.ghgsAffected ?? [],
            natImplementor: entityData.migratedData?.natImplementors ?? [],
            intImplementor: entityData.migratedData?.intImplementors ?? [],
            achievedReduct: entityData.migratedData?.achievedGHGReduction,
            expectedReduct: entityData.migratedData?.expectedGHGReduction,
          });
        }
      } catch {
        navigate('/actions');
      }
      setIsSaveButtonDisabled(true);
    }
  };

  const fetchCreatedKPIData = async () => {
    if (method !== 'create' && entId) {
      try {
        const response: any = await get(`national/kpis/achieved/action/${entId}`);
        if (response.status === 200 || response.status === 201) {
          const tempKpiList: CreatedKpiData[] = [];
          let tempKpiCounter = kpiCounter;
          response.data.forEach((kpi: any) => {
            tempKpiList.push({
              index: tempKpiCounter,
              creator: entId,
              id: kpi.kpiId,
              name: kpi.name,
              unit: kpi.kpiUnit,
              ...kpiDetailsFromApi(kpi),
              achieved: parseFloat(kpi.achieved ?? 0),
              expected: parseFloat(kpi.expected ?? 0),
              kpiAction: KPIAction.NONE,
            });
            tempKpiCounter = tempKpiCounter + 1;
          });
          setKpiCounter(tempKpiCounter);
          setCreatedKpiList(tempKpiList);

          if (tempKpiList.length > 0) {
            setHandleKPI(true);
          }
        }
      } catch (error: any) {
        console.log(error, t('kpiSearchFailed'));
      }
    }
  };

  const fetchConnectedProgrammeData = async () => {
    if (method !== 'create') {
      try {
        const payload = {
          filterAnd: [
            {
              key: 'actionId',
              operation: '=',
              value: entId,
            },
          ],
          sort: {
            key: 'programmeId',
            order: 'ASC',
          },
        };
        const response: any = await post('national/programmes/query', payload);

        const tempPRGData: ProgrammeData[] = [];

        response.data.forEach((prg: any, index: number) => {
          tempPRGData.push({
            key: index.toString(),
            programmeId: prg.programmeId,
            actionId: prg.action?.actionId,
            title: prg.title,
            type: prg.action?.type,
            status: prg.programmeStatus,
            subSectorsAffected: prg.affectedSubSector ?? [],
            estimatedInvestment: prg.migratedData[0]?.estimatedAmount ?? 0,
            ghgsAffected: prg.migratedData[0]?.ghgsAffected ?? [],
            types: prg.migratedData[0]?.types ?? [],
            natImplementer: prg.natImplementor ?? [],
            achievedReduction: prg.migratedData[0]?.achievedGHGReduction ?? 0,
            estimatedReduction: prg.migratedData[0]?.expectedGHGReduction ?? 0,
          });
        });

        setProgramData(tempPRGData);
      } catch (error: any) {
        displayErrorMessage(error);
      }
    }
  };

  const fetchConnectedActivityData = async () => {
    if (method !== 'create') {
      try {
        const payload = {
          filterAnd: [
            {
              key: 'parentId',
              operation: '=',
              value: entId,
            },
            {
              key: 'parentType',
              operation: '=',
              value: 'action',
            },
          ],
          sort: {
            key: 'activityId',
            order: 'ASC',
          },
        };

        const activityResponse: any = await post('national/activities/query', payload);
        const tempActivityData: ActivityData[] = [];

        activityResponse.data.forEach((act: any, index: number) => {
          tempActivityData.push({
            key: index.toString(),
            activityId: act.activityId,
            title: act.title,
            reductionMeasures: act.measure,
            status: act.status,
            natImplementor: act.nationalImplementingEntity ?? [],
            ghgsAffected: act.ghgsAffected,
            achievedReduction: act.achievedGHGReduction ?? 0,
            estimatedReduction: act.expectedGHGReduction ?? 0,
          });
        });

        setActivityData(tempActivityData);
      } catch (error: any) {
        displayErrorMessage(error);
      }
    }
  };

  const fetchSupportData = async () => {
    const supportPayload = {
      filterOr: [] as any[],
      sort: {
        key: 'supportId',
        order: 'ASC',
      },
    };

    if (activityData.length > 0) {
      try {
        activityData.forEach((activity) => {
          supportPayload.filterOr.push({
            key: 'activityId',
            operation: '=',
            value: activity.activityId,
          });
        });

        const supportResponse: any = await post('national/supports/query', supportPayload);

        const tempSupportData: SupportData[] = [];

        supportResponse.data.forEach((sup: any, index: number) => {
          tempSupportData.push({
            key: index.toString(),
            supportId: sup.supportId,
            financeNature: sup.financeNature,
            direction: sup.direction,
            finInstrument:
              sup.financeNature === 'International'
                ? sup.internationalFinancialInstrument
                : sup.nationalFinancialInstrument,
            estimatedUSD: getRounded(sup.requiredAmount ?? 0),
            estimatedLC: getRounded(sup.requiredAmountDomestic ?? 0),
            recievedUSD: getRounded(sup.receivedAmount ?? 0),
            recievedLC: getRounded(sup.receivedAmountDomestic ?? 0),
          });
        });

        setSupportData(tempSupportData);
      } catch (error: any) {
        displayErrorMessage(error);
      }
    } else {
      setSupportData([]);
    }
  };

  // Fetching Activity data and calculating migrated fields when attachment changes

  useEffect(() => {
    fetchSupportData();
  }, [activityData]);

  // Init Job

  useEffect(() => {
    Promise.all([
      // KPIs are part of the record's hash, so they are read after it: a change made in between
      // then shows up as a conflict instead of being lost
      fetchActionData().then(() => fetchCreatedKPIData()),
      fetchConnectedProgrammeData(),
      fetchConnectedActivityData(),
    ]).then(() => {
      setIsFirstRenderDone(true);
    });
  }, []);

  return (
    <div className="content-container">
      <ConfirmPopup
        key={'delete_popup'}
        icon={<DeleteOutlined style={{ color: '#ff4d4f', fontSize: '120px' }} />}
        isDanger={true}
        content={{
          primaryMsg: `${t('deletePrimaryMsg')} ${entId}`,
          secondaryMsg: t('deleteSecondaryMsg'),
          cancelTitle: t('entityAction:cancel'),
          actionTitle: t('entityAction:delete'),
        }}
        actionRef={entId}
        doAction={deleteEntity}
        open={openDeletePopup}
        setOpen={setOpenDeletePopup}
      />
      <div className="title-bar">
        <div className="body-title">{t(formTitle)}</div>
      </div>
      <Form
        form={form}
        onFinish={handleSubmit}
        onFinishFailed={handleSubmitFailed}
        layout="vertical"
        onValuesChange={handleValuesChange}
        initialValues={
          method === 'create' ? { exchangeRate: DEFAULT_ACTION_EXCHANGE_RATE } : undefined
        }
      >
        {!waitingForBE && isFirstRenderDone ? (
          <div className="action-form">
            <div className="form-section-card">
              <div className="form-section-header">{t('generalInfoTitle')}</div>
              {method !== 'create' && entId && (
                <EntityIdCard
                  calledIn="Action"
                  entId={entId}
                  isValidated={isValidated}
                ></EntityIdCard>
              )}
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">{t('actionForm:typeActionHeader')}</label>
                    }
                    name="type"
                    rules={method === 'create' ? [validation.required] : undefined}
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={method !== 'create'}
                      showSearch
                      onChange={(selectedValue) => setIsGasFlow(isGasFlowCheck(selectedValue))}
                    >
                      {Object.values(ActionType).map((aType) => (
                        <Option key={aType} value={aType}>
                          {aType}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('formHeader:ndcReferenceTitle')}
                      </label>
                    }
                    name="ndcReference"
                    rules={[validation.required]}
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                      optionFilterProp="label"
                    >
                      {ndcReferenceOptions.map((option) => (
                        <Option key={option.value} value={option.value} label={option.label}>
                          {option.label}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('actionTitle')}</label>}
                    name="title"
                    rules={[validation.required]}
                  >
                    <Input className="form-input-box" disabled={isView} />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('actionDescTitle')}</label>}
                    name="description"
                    rules={[validation.required]}
                  >
                    <TextArea rows={3} disabled={isView} />
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('actionObjectivesTitle')}</label>}
                    name="objective"
                    rules={[validation.required]}
                  >
                    <TextArea rows={3} disabled={isView} />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('formHeader:instrumentTypeHeader')}
                      </label>
                    }
                    name="instrumentType"
                    rules={[validation.required]}
                    getValueFromEvent={(values) =>
                      keepInformationNotAvailableExclusive(
                        values,
                        form.getFieldValue('instrumentType')
                      )
                    }
                  >
                    <Select
                      size="large"
                      mode="multiple"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      {Object.values(InstrumentType).map((instrument) => (
                        <Option key={instrument} value={instrument}>
                          {instrument}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('actionStatusTitle')}</label>}
                    name="status"
                    rules={[validation.required]}
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      {Object.values(ActionStatus).map((instrument) => (
                        <Option key={instrument} value={instrument}>
                          {instrument}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('formHeader:institutionResponsibleTitle')}
                      </label>
                    }
                    name="institutionResponsible"
                    rules={[validation.required]}
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                      optionFilterProp="label"
                    >
                      {institutionResponsibleOptions.map((option) => (
                        <Option key={option.value} value={option.value} label={option.label}>
                          {option.label}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <OtherSpecify
                    valueName="institutionResponsible"
                    textName="institutionResponsibleOther"
                    isView={isView}
                  />
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('actionForm:natImplementerActionHeader')}
                      </label>
                    }
                    name="natImplementor"
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      mode="multiple"
                      disabled={true}
                      optionFilterProp="label"
                    >
                      {natImplementorOptions.map((option) => (
                        <Option key={option.value} value={option.value} label={option.label}>
                          {option.label}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('actionForm:intImplementerActionHeader')}
                      </label>
                    }
                    name="intImplementor"
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      mode="multiple"
                      disabled={true}
                      optionFilterProp="label"
                    >
                      {intImplementorOptions.map((option) => (
                        <Option key={option.value} value={option.value} label={option.label}>
                          {option.label}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...quarterColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('formHeader:sectorsAffectedHeader')}
                      </label>
                    }
                    name="sector"
                    rules={[validation.required]}
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      {availableSectors.map((sector) => (
                        <Option key={sector} value={sector}>
                          {sector}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
                <Col {...quarterColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">{t('formHeader:subSectorTitle')}</label>
                    }
                    name="subSector"
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                      optionFilterProp="label"
                    >
                      {subSectorOptions.map((option) => (
                        <Option key={option.value} value={option.value} label={option.label}>
                          {option.label}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
                <Col {...quarterColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">{t('formHeader:startYearTitle')}</label>
                    }
                    name="startYear"
                    rules={[validation.required]}
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      <Option key={INFORMATION_NOT_AVAILABLE} value={INFORMATION_NOT_AVAILABLE}>
                        {t('common:informationNotAvailable')}
                      </Option>
                      {yearsList.map((year) => (
                        <Option key={year} value={year}>
                          {year}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
                <Col {...quarterColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">{t('formHeader:targetYearTitle')}</label>
                    }
                    name="targetYear"
                    dependencies={['startYear']}
                    rules={[validation.required, targetYearAfterStartYear]}
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      <Option key={INFORMATION_NOT_AVAILABLE} value={INFORMATION_NOT_AVAILABLE}>
                        {t('common:informationNotAvailable')}
                      </Option>
                      {yearsList.map((year) => (
                        <Option key={year} value={year}>
                          {year}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">{t('formHeader:natAnchorTitle')}</label>
                    }
                    name="natAnchor"
                    rules={[validation.required]}
                    getValueFromEvent={(values) =>
                      keepInformationNotAvailableExclusive(values, form.getFieldValue('natAnchor'))
                    }
                  >
                    <Select
                      optionFilterProp="children"
                      size="large"
                      mode="multiple"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      {natAnchorOptions.map((option) => (
                        <Option key={option.value} value={option.value}>
                          {option.label}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <OtherSpecify valueName="natAnchor" textName="natAnchorOther" isView={isView} />
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('formHeader:policyReferenceTitle')}
                      </label>
                    }
                    name="policyReference"
                    rules={[validation.required]}
                    getValueFromEvent={(values) =>
                      keepInformationNotAvailableExclusive(
                        values,
                        form.getFieldValue('policyReference')
                      )
                    }
                  >
                    <Select
                      optionFilterProp="label"
                      size="large"
                      mode="multiple"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      {policyReferenceOptions.map((option) => (
                        <Option key={option.value} value={option.value} label={option.label}>
                          {option.label}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('formHeader:contributionToSdgsTitle')}
                      </label>
                    }
                    name="contributionToSdgs"
                    rules={[validation.required]}
                    getValueFromEvent={(values) =>
                      keepInformationNotAvailableExclusive(
                        values,
                        form.getFieldValue('contributionToSdgs')
                      )
                    }
                  >
                    <Select
                      size="large"
                      mode="multiple"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                      optionFilterProp="children"
                    >
                      {Object.values(ConSDGs).map((sdg) => (
                        <Option key={sdg} value={sdg}>
                          {sdg}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <OtherSpecify
                    valueName="policyReference"
                    textName="policyReferenceOther"
                    isView={isView}
                  />
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('formHeader:nsdpReferenceTitle')}
                      </label>
                    }
                    name="nsdpReference"
                    rules={[validation.required]}
                  >
                    <TextArea rows={3} disabled={isView} />
                  </Form.Item>
                </Col>
              </Row>
              <div
                style={{ color: '#3A3541', opacity: 0.8, marginTop: '10px', marginBottom: '10px' }}
              >
                {t('actionForm:documentsActionHeader')}
              </div>
              <UploadFileGrid
                isSingleColumn={false}
                usedIn={method}
                buttonText={t('entityAction:upload')}
                storedFiles={storedFiles}
                uploadedFiles={uploadedFiles}
                setUploadedFiles={setUploadedFiles}
                removedFiles={filesToRemove}
                setRemovedFiles={setFilesToRemove}
                setIsSaveButtonDisabled={setIsSaveButtonDisabled}
              ></UploadFileGrid>
            </div>
            <div className="form-section-card">
              <div className="form-section-header">{t('actionForm:ndcInvestmentNeedsHeader')}</div>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('actionForm:exchangeRateUsdVuvTitle')}
                      </label>
                    }
                    name="exchangeRate"
                    dependencies={['estimatedInvestmentNeedsUsd', 'conditionality']}
                    rules={[
                      validation.required,
                      positiveExchangeRate,
                      maxTwoDecimals,
                      withinAmountLimit,
                    ]}
                  >
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      className="form-input-box"
                      onKeyDown={blockNonNumericKeys}
                      disabled={isView}
                    />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('actionForm:estInvestmentNeedsUsdTitle')}
                      </label>
                    }
                    name="estimatedInvestmentNeedsUsd"
                    dependencies={['exchangeRate', 'conditionality']}
                    rules={[
                      validation.required,
                      nonNegativeAmount,
                      maxTwoDecimals,
                      withinAmountLimit,
                    ]}
                  >
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      className="form-input-box"
                      onKeyDown={blockNonNumericKeys}
                      disabled={isView}
                    />
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('actionForm:conditionalityTitle')}
                      </label>
                    }
                    name="conditionality"
                    rules={[validation.required, conditionalityRange, maxTwoDecimals]}
                  >
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      className="form-input-box"
                      onKeyDown={blockNonNumericKeys}
                      disabled={isView}
                    />
                  </Form.Item>
                </Col>
              </Row>
              {/* Calculated values: no `name`, so they are not sent; the server works them out again. */}
              <Form.Item
                noStyle
                shouldUpdate={(prev, curr) =>
                  prev.exchangeRate !== curr.exchangeRate ||
                  prev.estimatedInvestmentNeedsUsd !== curr.estimatedInvestmentNeedsUsd ||
                  prev.conditionality !== curr.conditionality
                }
              >
                {({ getFieldValue }) => {
                  const calculated = calculateInvestmentNeeds(
                    getFieldValue('estimatedInvestmentNeedsUsd'),
                    getFieldValue('conditionality'),
                    getFieldValue('exchangeRate')
                  );
                  return (
                    <Row gutter={gutterSize}>
                      <Col {...halfColumnBps}>
                        <Form.Item
                          label={
                            <label className="form-item-header">
                              {t('actionForm:estInvestmentNeedsVuvTitle')}
                            </label>
                          }
                        >
                          <Input
                            className="form-input-box"
                            disabled
                            value={formatInvestmentAmount(calculated.estimatedInvestmentNeedsVuv)}
                          />
                        </Form.Item>
                      </Col>
                      <Col {...quarterColumnBps}>
                        <Form.Item
                          label={
                            <label className="form-item-header">
                              {t('actionForm:supportNeededUsdTitle')}
                            </label>
                          }
                        >
                          <Input
                            className="form-input-box"
                            disabled
                            value={formatInvestmentAmount(calculated.supportNeededUsd)}
                          />
                        </Form.Item>
                      </Col>
                      <Col {...quarterColumnBps}>
                        <Form.Item
                          label={
                            <label className="form-item-header">
                              {t('actionForm:supportNeededVuvTitle')}
                            </label>
                          }
                        >
                          <Input
                            className="form-input-box"
                            disabled
                            value={formatInvestmentAmount(calculated.supportNeededVuv)}
                          />
                        </Form.Item>
                      </Col>
                    </Row>
                  );
                }}
              </Form.Item>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('actionForm:internationalSourceTitle')}
                      </label>
                    }
                    name="internationalSource"
                  >
                    <Input className="form-input-box" disabled={isView} />
                  </Form.Item>
                </Col>
              </Row>
            </div>
            {method !== 'create' && programData.length > 0 && (
              <div className="form-section-card">
                <Row>
                  <Col {...attachTableHeaderBps} style={{ paddingTop: '6px' }}>
                    <div className="form-section-header">{t('programInfoTitle')}</div>
                  </Col>
                </Row>
                <Row>
                  <Col span={24}>
                    <LayoutTable
                      tableData={programData.slice(
                        (currentPage - 1) * pageSize,
                        (currentPage - 1) * pageSize + pageSize
                      )}
                      columns={progTableColumns}
                      loading={false}
                      pagination={{
                        current: currentPage,
                        pageSize: pageSize,
                        total: programData.length,
                        showQuickJumper: true,
                        pageSizeOptions: ['10', '20', '30'],
                        showSizeChanger: true,
                        style: { textAlign: 'center' },
                        locale: { page: '' },
                        position: ['bottomRight'],
                      }}
                      handleTableChange={handleTableChange}
                      emptyMessage={t('noProgramsMessage')}
                    />
                  </Col>
                </Row>
              </div>
            )}
            {method !== 'create' && activityData.length > 0 && (
              <div className="form-section-card">
                <Row>
                  <Col {...attachTableHeaderBps} style={{ paddingTop: '6px' }}>
                    <div className="form-section-header">{t('formHeader:activityInfoTitle')}</div>
                  </Col>
                </Row>
                <Row>
                  <Col span={24}>
                    <div style={{ overflowX: 'auto' }}>
                      <LayoutTable
                        tableData={activityData}
                        columns={activityTableColumns}
                        loading={false}
                        pagination={{
                          current: activityCurrentPage,
                          pageSize: activityPageSize,
                          total: activityData.length,
                          showQuickJumper: true,
                          pageSizeOptions: ['10', '20', '30'],
                          showSizeChanger: true,
                          style: { textAlign: 'center' },
                          locale: { page: '' },
                          position: ['bottomRight'],
                        }}
                        handleTableChange={handleActivityTableChange}
                        emptyMessage={t('formHeader:noActivityMessage')}
                      />
                    </div>
                  </Col>
                </Row>
              </div>
            )}
            {method !== 'create' && supportData.length > 0 && (
              <div className="form-section-card">
                <Row>
                  <Col span={20}>
                    <div className="form-section-header">{t('formHeader:supportInfoTitle')}</div>
                  </Col>
                </Row>
                <Row>
                  <Col span={24}>
                    <LayoutTable
                      tableData={supportData}
                      columns={supportTableColumns}
                      loading={false}
                      pagination={{
                        current: supportCurrentPage,
                        pageSize: supportPageSize,
                        total: supportData.length,
                        showQuickJumper: true,
                        pageSizeOptions: ['10', '20', '30'],
                        showSizeChanger: true,
                        style: { textAlign: 'center' },
                        locale: { page: '' },
                        position: ['bottomRight'],
                      }}
                      handleTableChange={handleSupportTableChange}
                      emptyMessage={t('formHeader:noSupportMessage')}
                    />
                  </Col>
                </Row>
              </div>
            )}
            <div className="form-section-card">
              <div className="form-section-header">
                {isGasFlow ? t('formHeader:actionResultsInfoTitle') : t('formHeader:kpiInfoTitle')}
              </div>
              {isGasFlow && (
                <>
                  <Row gutter={gutterSize}>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">{t('formHeader:ghgAffected')}</label>
                        }
                        name="ghgsAffected"
                      >
                        <Select
                          size="large"
                          style={{ fontSize: inputFontSize }}
                          mode="multiple"
                          disabled={true}
                        ></Select>
                      </Form.Item>
                    </Col>
                  </Row>
                  <div className="form-section-sub-header">{t('formHeader:emissionInfoTitle')}</div>
                  <Row gutter={gutterSize}>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">{t('formHeader:achieved')}</label>
                        }
                        name="achievedReduct"
                      >
                        <Input className="form-input-box" disabled />
                      </Form.Item>
                    </Col>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">{t('formHeader:expected')}</label>
                        }
                        name="expectedReduct"
                      >
                        <Input className="form-input-box" disabled />
                      </Form.Item>
                    </Col>
                  </Row>
                </>
              )}
              {(method === 'create' ||
                method === 'update' ||
                (method === 'view' && createdKpiList.length > 0)) &&
                isGasFlow && (
                  <div className="form-section-sub-header">{t('formHeader:kpiInfoTitle')}</div>
                )}
              {method === 'view' &&
                createdKpiList.map((createdKPI: CreatedKpiData) => (
                  <ViewKpi
                    key={createdKPI.index}
                    index={createdKPI.index}
                    inherited={false}
                    headerNames={[
                      t('actionForm:kpiNameActionHeader'),
                      t('actionForm:kpiUnitActionHeader'),
                      t('actionForm:achievedActionHeader'),
                      t('actionForm:expectedActionHeader'),
                    ]}
                    kpi={createdKPI}
                    callingEntityId={entId}
                    ownerEntityId={entId}
                  ></ViewKpi>
                ))}
              {method === 'update' &&
                createdKpiList.map((createdKPI: CreatedKpiData) => (
                  <EditKpi
                    key={createdKPI.index}
                    index={createdKPI.index}
                    form={form}
                    rules={[validation.required]}
                    isFromActivity={false}
                    headerNames={[
                      t('actionForm:kpiNameActionHeader'),
                      t('actionForm:kpiUnitActionHeader'),
                      t('actionForm:achievedActionHeader'),
                      t('actionForm:expectedActionHeader'),
                    ]}
                    kpi={createdKPI}
                    updateKPI={updateKPI}
                    removeKPI={removeKPI}
                  ></EditKpi>
                ))}
              {newKpiList.map((newKPI: NewKpiData) => (
                <NewKpi
                  key={newKPI.index}
                  form={form}
                  rules={[validation.required]}
                  index={newKPI.index}
                  headerNames={[
                    t('actionForm:kpiNameActionHeader'),
                    t('actionForm:kpiUnitActionHeader'),
                    t('actionForm:achievedActionHeader'),
                    t('actionForm:expectedActionHeader'),
                  ]}
                  updateKPI={updateKPI}
                  removeKPI={removeKPI}
                ></NewKpi>
              ))}
              <Row justify={'space-between'}>
                <Col span={2}>
                  {!isView && (
                    <Button
                      icon={<PlusCircleOutlined style={{ color: '#3A3541' }} />}
                      className="create-kpi-button"
                      onClick={createKPI}
                    >
                      <span className="kpi-add-text">{t('entityAction:addKPI')}</span>
                    </Button>
                  )}
                </Col>
                <Col span={20}>{!isView && <InfoKpi />}</Col>
              </Row>
            </div>
            {method !== 'create' && (
              <div className="form-section-timelineCard">
                <div className="form-section-header">{t('formHeader:updatesInfoTitle')}</div>
                <UpdatesTimeline recordType={'action'} recordId={entId} />
              </div>
            )}
            {method === 'create' && (
              <Row className="sticky-footer" gutter={20} justify={'end'}>
                <Col>
                  <Button
                    type="default"
                    size="large"
                    block
                    onClick={() => {
                      navigate('/actions');
                    }}
                  >
                    {t('entityAction:cancel')}
                  </Button>
                </Col>
                <Col {...shortButtonBps}>
                  <Form.Item>
                    <Button type="primary" size="large" block htmlType="submit">
                      {t('entityAction:add')}
                    </Button>
                  </Form.Item>
                </Col>
              </Row>
            )}
            {method === 'view' && (
              <Row className="sticky-footer" gutter={20} justify={'end'}>
                <Col>
                  <Button
                    type="default"
                    size="large"
                    block
                    onClick={() => {
                      navigate('/actions');
                    }}
                  >
                    {t('entityAction:back')}
                  </Button>
                </Col>
                {ability.can(Action.Validate, ActionEntity) && (
                  <Col>
                    <Form.Item>
                      <Tooltip
                        placement="topRight"
                        title={
                          !isValidationAllowed ? t('error:validationPermissionRequired') : undefined
                        }
                        showArrow={false}
                      >
                        <Button
                          type="primary"
                          size="large"
                          block
                          onClick={() => {
                            validateEntity();
                          }}
                          loading={waitingForValidation}
                          disabled={!isValidationAllowed}
                        >
                          {isValidated ? t('entityAction:unvalidate') : t('entityAction:validate')}
                        </Button>
                      </Tooltip>
                    </Form.Item>
                  </Col>
                )}
              </Row>
            )}
            {method === 'update' && (
              <Row className="sticky-footer" gutter={20} justify={'end'}>
                <Col>
                  <Button
                    type="default"
                    size="large"
                    block
                    onClick={() => {
                      navigate('/actions');
                    }}
                  >
                    {t('entityAction:cancel')}
                  </Button>
                </Col>
                {ability.can(Action.Delete, ActionEntity) && (
                  <Col>
                    <Button
                      type="default"
                      size="large"
                      block
                      onClick={() => {
                        deleteClicked();
                      }}
                      style={{ color: 'red', borderColor: 'red' }}
                    >
                      {t('entityAction:delete')}
                    </Button>
                  </Col>
                )}
                <Col {...shortButtonBps}>
                  <Form.Item>
                    <Button
                      type="primary"
                      size="large"
                      block
                      htmlType="submit"
                      disabled={isSaveButtonDisabled}
                    >
                      {t('entityAction:update')}
                    </Button>
                  </Form.Item>
                </Col>
              </Row>
            )}
          </div>
        ) : (
          <Spin className="loading-center" size="large" />
        )}
      </Form>
    </div>
  );
};

export default actionForm;
