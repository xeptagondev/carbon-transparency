import { useTranslation } from 'react-i18next';
import { Row, Col, Input, Button, Form, Select, message, Spin, Tooltip, Checkbox } from 'antd';
import { useEffect, useState } from 'react';
import LayoutTable from '../../../Components/common/Table/layout.table';
import { useNavigate, useParams } from 'react-router-dom';
import UploadFileGrid from '../../../Components/Upload/uploadFiles';
import { useConnection } from '../../../Context/ConnectionContext/connectionContext';
import './activityForm.scss';
import { ParentType } from '../../../Enums/parentType.enum';
import TimelineTable from '../../../Components/Timeline/timeline';
import {
  ActualRows,
  ActualTimeline,
  ExpectedRows,
  ExpectedTimeline,
} from '../../../Definitions/mtgTimeline.definition';
import { ActivityStatus, ImplMeans, Measure } from '../../../Enums/activity.enum';
import {
  INFORMATION_NOT_AVAILABLE,
  isYearNotAvailable,
  yearToFormValue,
  yearToPayload,
} from '../../../Utils/informationNotAvailable';
import { GHGS, KPIAction } from '../../../Enums/shared.enum';
import EntityIdCard from '../../../Components/EntityIdCard/entityIdCard';
import { SupportData } from '../../../Definitions/supportDefinitions';
import { ActivityMigratedData, ParentData } from '../../../Definitions/activityDefinitions';
import { FormLoadProps } from '../../../Definitions/InterfacesAndType/formInterface';
import { getValidationRules } from '../../../Utils/validationRules';
import {
  calculateArraySum,
  delay,
  doesUserHaveValidatePermission,
  getFormTitle,
  getRounded,
  isAdaptationFlowCheck,
  isGasFlowCheck,
  subtractTwoArrays,
} from '../../../Utils/utilServices';
import { ProjectLocation } from '../../../Enums/projectLocation.enum';
import {
  GgaDimensionalTarget,
  GgaDomain,
  GgaPrioritySystem,
  GgaThematicTarget,
} from '../../../Enums/gga.enum';
import { Action } from '../../../Enums/action.enum';
import { ActivityEntity } from '../../../Entities/activity';
import { useAbilityContext } from '../../../Casl/Can';
import { getSupportTableColumns } from '../../../Definitions/columns/supportColumns';
import UpdatesTimeline from '../../../Components/UpdateTimeline/updates';
import { CreatedKpiData, NewKpiData } from '../../../Definitions/kpiDefinitions';
import {
  achievementForForm,
  achievementFromApi,
  activityKpiPayload,
  kpiDetailsFromApi,
  parentAchievementPayload,
  parseKpiInput,
} from '../../../Utils/kpiDetails';
import { NewKpi } from '../../../Components/KPI/newKpi';
import InfoKpi from '../../../Components/KPI/InfoKpi';
import { ViewKpi } from '../../../Components/KPI/viewKpi';
import { EditKpi } from '../../../Components/KPI/editKpi';
import { processOptionalFields } from '../../../Utils/optionalValueHandler';
import OtherSpecify from '../../../Components/OtherSpecify/otherSpecify';
import {
  halfColumnBps,
  mtgHalfColumnBps,
  mtgSaveButtonBps,
  mtgTableHeaderBps,
  shortButtonBps,
} from '../../../Definitions/breakpoints/breakpoints';
import { displayErrorMessage } from '../../../Utils/errorMessageHandler';
import {
  isRecordChangedError,
  isSaveOutcomeUnknown,
  showAchievementsNotSavedNotice,
  showRecordChangedNotice,
  showSaveNotConfirmedNotice,
} from '../../../Utils/recordHash';
import { StoredData, UploadData } from '../../../Definitions/uploadDefinitions';
import { useUserContext } from '../../../Context/UserInformationContext/userInformationContext';
import ConfirmPopup from '../../../Components/Popups/Confirmation/confirmPopup';
import { DeleteOutlined, PlusCircleOutlined } from '@ant-design/icons';
import { CheckboxChangeEvent } from 'antd/lib/checkbox';
import { IpccSubSector } from '../../../Enums/ipcc.subsector.enum';
import { useReferenceOptions } from '../../../Utils/useReferenceOptions';
import { ReferenceDataList } from '../../../Enums/referenceData.enum';

const { Option } = Select;
const { TextArea } = Input;

const gutterSize = 30;
const inputFontSize = '13px';
const currentYear = new Date().getFullYear();
const ACTIVITY_GIP_PLACEHOLDER = 'TBD000';

const clearGgaFormValues = {
  ggaThematicTargets: undefined,
  ggaDimensionalTargets: undefined,
  ggaDomains: undefined,
  ggaPrioritySystems: undefined,
};

const ActivityForm: React.FC<FormLoadProps> = ({ method }) => {
  const [form] = Form.useForm();
  const { t } = useTranslation([
    'activityForm',
    'formHeader',
    'entityAction',
    'error',
    'timelineTable',
    'common',
  ]);

  const isView: boolean = method === 'view' ? true : false;
  const formTitle = getFormTitle('Activity', method);

  const navigate = useNavigate();
  const { get, post, put, delete: del } = useConnection();
  const natImplementorOptions = useReferenceOptions(ReferenceDataList.NATIONAL_IMPLEMENTING_ENTITY);
  const intImplementorOptions = useReferenceOptions(
    ReferenceDataList.INTERNATIONAL_IMPLEMENTING_ENTITY
  );
  const recipientOptions = useReferenceOptions(ReferenceDataList.RECIPIENT_ENTITY);
  const technologyTypeOptions = useReferenceOptions(ReferenceDataList.TYPE_OF_TECHNOLOGY);
  const ability = useAbilityContext();
  const { isValidationAllowed, setIsValidationAllowed } = useUserContext();
  const { entId } = useParams();

  // Form Validation Rules

  const validation = getValidationRules(method);

  // ML: get the list of years for startYear and endYear options
  const yearsList: number[] = [];
  for (let year = 2013; year <= 2050; year++) {
    yearsList.push(year);
  }

  // Entity Validation Status

  const [isValidated, setIsValidated] = useState<boolean>(false);

  // Parent Selection State

  const [parentType, setParentType] = useState<string>();
  const [connectedParentId, setConnectedParentId] = useState<string>();
  const [parentList, setParentList] = useState<ParentData[]>([]);

  // form state

  const [activityMigratedData, setActivityMigratedData] = useState<ActivityMigratedData>();
  const [uploadedFiles, setUploadedFiles] = useState<UploadData[]>([]);
  const [storedFiles, setStoredFiles] = useState<StoredData[]>([]);
  const [filesToRemove, setFilesToRemove] = useState<string[]>([]);

  const [isSaveButtonDisabled, setIsSaveButtonDisabled] = useState(true);

  const [isGasFlow, setIsGasFlow] = useState<boolean>(false);
  const [isAdaptationFlow, setIsAdaptationFlow] = useState<boolean>(false);

  // First Render Check

  const [isFirstRenderDone, setIsFirstRenderDone] = useState<boolean>(false);

  // Spinner When Form Submit Occurs

  const [waitingForBE, setWaitingForBE] = useState<boolean>(false);
  const [waitingForValidation, setWaitingForValidation] = useState<boolean>(false);

  // Methodology Doc state

  const [uploadedMthFiles, setUploadedMthFiles] = useState<UploadData[]>([]);
  const [storedMthFiles, setStoredMthFiles] = useState<StoredData[]>([]);
  const [mthFilesToRemove, setMthFilesToRemove] = useState<string[]>([]);

  // Results Doc state

  const [uploadedRstFiles, setUploadedRstFiles] = useState<UploadData[]>([]);
  const [storedRstFiles, setStoredRstFiles] = useState<StoredData[]>([]);
  const [rstFilesToRemove, setRstFilesToRemove] = useState<string[]>([]);

  // Support state

  const [supportData, setSupportData] = useState<SupportData[]>([]);
  const [supportCurrentPage, setCurrentPage] = useState<any>(1);
  const [supportPageSize, setPageSize] = useState<number>(10);

  // Popup Definition

  const [openDeletePopup, setOpenDeletePopup] = useState<boolean>(false);

  // Detach Entity Data

  // KPI State

  const [kpiCounter, setKpiCounter] = useState<number>(0);
  const [inheritedKpiList, setInheritedKpiList] = useState<CreatedKpiData[]>([]);
  // KPIs owned by the activity (TRAN-275); sent with the activity only once loaded
  const [createdKpiList, setCreatedKpiList] = useState<CreatedKpiData[]>([]);
  const [newKpiList, setNewKpiList] = useState<NewKpiData[]>([]);
  // Identifies the version of the record this page loaded; a save sends it back
  const [recordHash, setRecordHash] = useState<string>();
  const [ownKpisLoaded, setOwnKpisLoaded] = useState<boolean>(false);
  const [shouldFetchParentKpi, setShouldFetchParentKpi] = useState<boolean>(false);

  // MTG Timeline State

  const [expectedTimeline, setExpectedTimeline] = useState<ExpectedTimeline[]>([]);
  const [actualTimeline, setActualTimeline] = useState<ActualTimeline[]>([]);
  const [mtgStartYear, setMtgStartYear] = useState<number>(0);
  const [selectedGhg, setSelectedGhg] = useState<GHGS>();
  const [isMtgButtonEnabled, setIsMtgButtonEnabled] = useState(false);
  // A second click would send the hash that the first timeline save is replacing
  const [isSavingMtg, setIsSavingMtg] = useState<boolean>(false);

  const [gwpSettings, setGwpSettings] = useState<{ CH4: number; N2O: number }>();

  // ML: Set the activity start and end year
  const [startYear1, setStartYear] = useState<number | string>();
  const [endYear1, setEndYear] = useState<number | string>();

  // KL: Achieved GHG Reduction Alternate
  const [isAchievedAlternate, setIsAchievedAlternate] = useState<boolean>(false);

  // Initialization Logic

  const mtgRange = 30;

  const resetGasFlowOptions = () => {
    setIsGasFlow(false);
    setSelectedGhg(undefined);
    setExpectedTimeline([]);
    setActualTimeline([]);

    form.setFieldsValue({
      measure: undefined,
      ghgsAffected: undefined,
      achievedGHGReduction: undefined,
      expectedGHGReduction: undefined,
    });
  };

  const handleParentIdSelect = (id: string) => {
    try {
      resetGasFlowOptions();
    } finally {
      setConnectedParentId(id);
      setShouldFetchParentKpi(true);

      if (id === undefined && method === 'create') {
        setMtgStartYear(0);
      }
      // KL: set Mitigation Start year to activity startYear
      // setMtgStartYear(startYear1 ?? 0);
    }
  };

  const handleParentTypeSelect = (value: string) => {
    try {
      resetGasFlowOptions();
    } finally {
      setParentType(value);
      setConnectedParentId(undefined);

      if (method === 'create') {
        setMtgStartYear(0);
      }

      form.setFieldsValue({
        parentId: '',
        parentDescription: '',
      });
    }
  };

  const fetchGwpSettings = async () => {
    let response: any;
    try {
      response = await get(`national/settings/GWP`);

      if (response.status === 200 || response.status === 201) {
        setGwpSettings({
          CH4: response.data.gwp_ch4,
          N2O: response.data.gwp_n2o,
        });
      }
    } catch (error) {
      console.log('Error fetching GWP values:', error);
    }
  };

  // KPI Achievement Resolve

  // Returns false when the achievements could not be saved
  const resolveKPIAchievements = async (activityId: string | undefined, hash: string) => {
    if (inheritedKpiList.length > 0 && activityId) {
      const achievements = inheritedKpiList
        .map((inheritedKpi) => parentAchievementPayload(inheritedKpi, activityId))
        .filter((achievement) => achievement !== undefined);

      if (achievements.length > 0) {
        try {
          await post('national/kpis/achievements/add', { achievements, recordHash: hash });
        } catch (error: any) {
          // The activity is already saved, so the "record changed" wording (save stopped) would
          // be wrong here. Any other reason is shown as the server gives it.
          if (!isRecordChangedError(error)) {
            displayErrorMessage(error);
          }
          return false;
        }
      }
    }
    return true;
  };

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
        const response: any = await post('national/activities/validateStatus', payload);

        if (response.status === 200 || response.status === 201) {
          message.open({
            type: 'success',
            content: isValidated ? t('activityUnvalidateSuccess') : t('activityValidateSuccess'),
            duration: 3,
            style: { textAlign: 'right', marginRight: 15, marginTop: 10 },
          });

          navigate('/activities');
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
    setOpenDeletePopup(true);
  };

  const deleteEntity = async () => {
    try {
      setWaitingForBE(true);
      await delay(1000);

      if (entId) {
        const payload = {
          entityId: entId,
        };
        const response: any = await del('national/activities/delete', payload);

        if (response.status === 200 || response.status === 201) {
          message.open({
            type: 'success',
            content: t('activityDeleteSuccess'),
            duration: 3,
            style: { textAlign: 'right', marginRight: 15, marginTop: 10 },
          });

          navigate('/activities');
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

  // Update KPI ACH Values

  const updateKPI = (
    index: number,
    property: keyof CreatedKpiData,
    value: any,
    inWhich: 'created' | 'new'
  ): void => {
    const parsed = parseKpiInput(property, value);
    if (inWhich === 'new') {
      setNewKpiList((prevKpiList) =>
        prevKpiList.map((kpi) => (kpi.index === index ? { ...kpi, [property]: parsed } : kpi))
      );
      return;
    }
    // indexes are unique across the parent and own lists
    const isReport = property === 'achieved' || property === 'additionalInfo';
    setCreatedKpiList((prevKpiList) =>
      prevKpiList.map((kpi) =>
        kpi.index === index
          ? {
              ...kpi,
              [property]: parsed,
              kpiAction: isReport ? kpi.kpiAction : KPIAction.UPDATED,
            }
          : kpi
      )
    );
    setInheritedKpiList((prevKpiList) =>
      prevKpiList.map((kpi) =>
        kpi.index === index ? { ...kpi, [property]: parsed, touched: true } : kpi
      )
    );
  };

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
    setIsSaveButtonDisabled(false);
  };

  const removeKPI = (kpiIndex: number, inWhich: 'created' | 'new') => {
    if (inWhich === 'new') {
      setNewKpiList((prevList) => prevList.filter((kpi) => kpi.index !== kpiIndex));
    } else {
      setCreatedKpiList((prevList) => prevList.filter((kpi) => kpi.index !== kpiIndex));
    }
    setIsSaveButtonDisabled(false);
    form.setFieldsValue({
      [`kpi_name_${kpiIndex}`]: undefined,
      [`kpi_other_${kpiIndex}`]: undefined,
      [`kpi_unit_${kpiIndex}`]: undefined,
      [`kpi_exp_${kpiIndex}`]: undefined,
      [`kpi_ach_${kpiIndex}`]: undefined,
      [`kpi_type_${kpiIndex}`]: undefined,
      [`kpi_base_${kpiIndex}`]: undefined,
      [`kpi_desc_${kpiIndex}`]: undefined,
      [`kpi_info_${kpiIndex}`]: undefined,
    });
  };

  const kpiHeaderNames = [
    t('formHeader:kpiName'),
    t('formHeader:kpiUnit'),
    t('formHeader:kpiAchievedHeader'),
    t('formHeader:kpiExpectedHeader'),
  ];

  // Column Definition
  const supportTableColumns = getSupportTableColumns();

  // Table Behaviour

  const handleSupportTableChange = (pagination: any) => {
    setCurrentPage(pagination.current);
    setPageSize(pagination.pageSize);
  };

  // Save Button Enable when form value change

  const handleValuesChange = () => {
    setIsSaveButtonDisabled(false);
  };

  // MTG timeline Fields Mapping

  const mtgFieldMapping = (longName: string) => {
    switch (longName) {
      case 'Baseline Emissions (without measures)':
        return 'baselineEmissions';
      case 'Activity Emissions (with measures)':
        return 'activityEmissionsWithM';
      case 'Activity Emissions (with additional measures)':
        return 'activityEmissionsWithAM';
      case 'Expected Emission Reductions (with measures)':
        return 'expectedEmissionReductWithM';
      case 'Expected Emission Reductions (with additional measures)':
        return 'expectedEmissionReductWithAM';
      case 'Baseline Actual Emissions':
        return 'baselineActualEmissions';
      case 'Activity Actual Emissions':
        return 'activityActualEmissions';
      case 'Actual Equivalent Emission Reductions':
        return 'actualEmissionReduct';
      default:
        return '';
    }
  };

  // Find GWP Value

  const findGWP = () => {
    switch (selectedGhg) {
      case GHGS.CH:
        return gwpSettings?.CH4 ?? 1;
      case GHGS.NO:
        return gwpSettings?.N2O ?? 1;
      default:
        return 1;
    }
  };

  // Find MTG Unit

  const findUnit = (ghg: GHGS | undefined) => {
    if (ghg) {
      const mtgUnit = [GHGS.CO, GHGS.CH, GHGS.NO].includes(ghg) ? ghg : GHGS.COE;
      return mtgUnit;
    } else {
      return GHGS.COE;
    }
  };

  // Set mtg timeline data to default values

  const setDefaultTimelineValues = () => {
    if (mtgStartYear && selectedGhg) {
      const endYear = mtgStartYear + mtgRange;
      const mtgUnit = findUnit(selectedGhg);

      const tempExpectedEntries: ExpectedTimeline[] = [];
      const tempActualEntries: ActualTimeline[] = [];

      Object.entries(ExpectedRows).forEach(([key, value]) => {
        const expectedGhgValue =
          key === 'ROW_ONE' || key === 'ROW_TWO' || key === 'ROW_THREE' ? `kt${mtgUnit}` : value[0];
        const rowData: ExpectedTimeline = {
          key: key,
          ghg: expectedGhgValue,
          topic: value[1],
          total: 0,
          values: new Array(Math.min(endYear, 2050) + 1 - mtgStartYear).fill(0),
        };
        tempExpectedEntries.push(rowData);
      });

      Object.entries(ActualRows).forEach(([key, value]) => {
        const actualGhgValue = key === 'ROW_ONE' || key === 'ROW_TWO' ? `kt${mtgUnit}` : value[0];
        const rowData: ActualTimeline = {
          key: key,
          ghg: actualGhgValue,
          topic: value[1],
          total: 0,
          values: new Array(Math.min(endYear, 2050) + 1 - mtgStartYear).fill(0),
        };
        tempActualEntries.push(rowData);
      });

      setExpectedTimeline(tempExpectedEntries);
      setActualTimeline(tempActualEntries);
    }
  };

  // Get mtg timeline data

  const fetchMtgTimelineData = async () => {
    if (method !== 'create' && entId && selectedGhg) {
      let response: any;
      try {
        response = await get(`national/activities/mitigation/${entId}`);

        if (response.status === 200 || response.status === 201) {
          setMtgStartYear(response.data.startYear);

          const mtgUnit = findUnit(selectedGhg);

          const tempExpectedEntries: ExpectedTimeline[] = [];
          const tempActualEntries: ActualTimeline[] = [];

          Object.entries(ExpectedRows).forEach(([key, value]) => {
            const expectedGhgValue =
              key === 'ROW_ONE' || key === 'ROW_TWO' || key === 'ROW_THREE'
                ? `kt${mtgUnit}`
                : value[0];
            const rowData: ExpectedTimeline = {
              key: key,
              ghg: expectedGhgValue,
              topic: value[1],
              total: response.data.expected.total[mtgFieldMapping(value[1])],
              values: response.data.expected[mtgFieldMapping(value[1])],
            };
            tempExpectedEntries.push(rowData);
          });

          Object.entries(ActualRows).forEach(([key, value]) => {
            const actualGhgValue =
              key === 'ROW_ONE' || key === 'ROW_TWO' ? `kt${mtgUnit}` : value[0];
            const rowData: ActualTimeline = {
              key: key,
              ghg: actualGhgValue,
              topic: value[1],
              total: response.data.actual.total[mtgFieldMapping(value[1])],
              values: response.data.actual[mtgFieldMapping(value[1])],
            };
            tempActualEntries.push(rowData);
          });

          setExpectedTimeline(tempExpectedEntries);
          setActualTimeline(tempActualEntries);
        } else {
          setDefaultTimelineValues();
        }
      } catch (error) {
        console.error('Error fetching timeline data:', error);
        setDefaultTimelineValues();
      }
    }
  };

  // Mtg Data Change

  const onMtgValueEnter = (
    tableType: 'expected' | 'actual',
    rowId: string,
    year: any,
    value: string
  ) => {
    const newValue = value ? parseFloat(parseFloat(value).toFixed(2)) : 0;

    if (tableType === 'expected') {
      const updatedTimeline = expectedTimeline.map((entry) => {
        if (entry.topic === rowId) {
          entry.values[year - mtgStartYear] = newValue;
          entry.total = calculateArraySum(entry.values);
          return entry;
        }
        return entry;
      });

      // Updating calculated values
      if (rowId === updatedTimeline[0].topic || rowId === updatedTimeline[1].topic) {
        updatedTimeline[3].values = subtractTwoArrays(
          updatedTimeline[0].values,
          updatedTimeline[1].values,
          findGWP()
        );
        updatedTimeline[3].total = calculateArraySum(updatedTimeline[3].values);
      }

      if (rowId === updatedTimeline[0].topic || rowId === updatedTimeline[2].topic) {
        updatedTimeline[4].values = subtractTwoArrays(
          updatedTimeline[0].values,
          updatedTimeline[2].values,
          findGWP()
        );
        updatedTimeline[4].total = calculateArraySum(updatedTimeline[4].values);
      }

      setExpectedTimeline(updatedTimeline);
    } else {
      const updatedTimeline = actualTimeline.map((entry) => {
        if (entry.topic === rowId) {
          entry.values[year - mtgStartYear] = newValue;
          entry.total = calculateArraySum(entry.values);
          return entry;
        }
        return entry;
      });

      // Updating calculated values
      updatedTimeline[2].values = subtractTwoArrays(
        updatedTimeline[0].values,
        updatedTimeline[1].values,
        findGWP()
      );
      updatedTimeline[2].total = calculateArraySum(updatedTimeline[2].values);

      setActualTimeline(updatedTimeline);
    }
    setIsMtgButtonEnabled(true);
  };

  // MTG timeline update

  const updateMtgTimeline = async () => {
    try {
      if (entId) {
        const payload = {
          activityId: entId,
          mitigationTimeline: {
            expected: {
              baselineEmissions: expectedTimeline[0].values,
              activityEmissionsWithM: expectedTimeline[1].values,
              activityEmissionsWithAM: expectedTimeline[2].values,
              expectedEmissionReductWithM: expectedTimeline[3].values,
              expectedEmissionReductWithAM: expectedTimeline[4].values,
              total: {
                baselineEmissions: expectedTimeline[0].total,
                activityEmissionsWithM: expectedTimeline[1].total,
                activityEmissionsWithAM: expectedTimeline[2].total,
                expectedEmissionReductWithM: expectedTimeline[3].total,
                expectedEmissionReductWithAM: expectedTimeline[4].total,
              },
            },
            actual: {
              baselineActualEmissions: actualTimeline[0].values,
              activityActualEmissions: actualTimeline[1].values,
              actualEmissionReduct: actualTimeline[2].values,
              total: {
                baselineActualEmissions: actualTimeline[0].total,
                activityActualEmissions: actualTimeline[1].total,
                actualEmissionReduct: actualTimeline[2].total,
              },
            },
          },
          achievedGHGReduction: parseFloat(form.getFieldValue('achievedGHGReduction')),
          expectedGHGReduction: parseFloat(form.getFieldValue('expectedGHGReduction')),
          recordHash,
        };
        setIsSavingMtg(true);
        const response: any = await put('national/activities/mitigation/update', payload);

        if (response.status === 200 || response.status === 201) {
          message.open({
            type: 'success',
            content: t('mtgUpdateSuccess'),
            duration: 3,
            style: { textAlign: 'right', marginRight: 15, marginTop: 10 },
          });

          setRecordHash(response.data.recordHash);
          setIsMtgButtonEnabled(false);
        }
      }
    } catch (error: any) {
      if (isRecordChangedError(error)) {
        showRecordChangedNotice();
      } else {
        displayErrorMessage(error, `${entId} Mitigation Timeline Failed to Update`);
      }
    } finally {
      setIsSavingMtg(false);
    }
  };

  // Form Submit

  const handleSubmit = async (payload: any) => {
    if (method === 'update' && isMtgButtonEnabled) {
      displayErrorMessage('', t('saveMtgFirst'));
      return;
    }
    let saved = false;
    try {
      setWaitingForBE(true);

      for (const key in payload) {
        if (key.startsWith('kpi_')) {
          delete payload[key];
        }
      }

      if (method === 'create') {
        payload.kpis = newKpiList.map(activityKpiPayload);
      } else if (method === 'update' && ownKpisLoaded) {
        payload.kpis = [...newKpiList, ...createdKpiList].map(activityKpiPayload);
      }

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
      // KL : To allow items not associated to a parent
      if (!payload.parentId) {
        payload.parentId = '';
      }
      // ML - add the user input startYear and endYear and the calculated expectedTimeFrame to payload
      // An empty year is "Information not available": it is sent as null, and so is the time frame
      payload.startYear = yearToPayload(payload.startYear1);
      payload.endYear = yearToPayload(payload.endYear1);
      payload.expectedTimeFrame =
        payload.startYear === null || payload.endYear === null
          ? null
          : parseInt(payload.expectedTimeFrame);

      payload.comments = payload.comment;

      payload.achievedGHGReduction = parseFloat(payload.achievedGHGReduction);
      payload.expectedGHGReduction = parseFloat(payload.expectedGHGReduction);

      payload.mitigationInfo = {
        mitigationMethodology: payload.mtgMethodName,
        mitigationMethodologyDescription: payload.mtgMethodDesc,
        mitigationCalcEntity: payload.mtgCalculateEntity,
        comments: payload.mtgComments,
        methodologyDocuments: [],
        resultDocuments: [],
      };

      // The timeline needs the activity years: without them the activity is saved without one
      if (method === 'create' && selectedGhg && mtgStartYear) {
        payload.mitigationTimeline = {
          expected: {
            baselineEmissions: expectedTimeline[0].values,
            activityEmissionsWithM: expectedTimeline[1].values,
            activityEmissionsWithAM: expectedTimeline[2].values,
            expectedEmissionReductWithM: expectedTimeline[3].values,
            expectedEmissionReductWithAM: expectedTimeline[4].values,
            total: {
              baselineEmissions: expectedTimeline[0].total,
              activityEmissionsWithM: expectedTimeline[1].total,
              activityEmissionsWithAM: expectedTimeline[2].total,
              expectedEmissionReductWithM: expectedTimeline[3].total,
              expectedEmissionReductWithAM: expectedTimeline[4].total,
            },
          },
          actual: {
            baselineActualEmissions: actualTimeline[0].values,
            activityActualEmissions: actualTimeline[1].values,
            actualEmissionReduct: actualTimeline[2].values,
            total: {
              baselineActualEmissions: actualTimeline[0].total,
              activityActualEmissions: actualTimeline[1].total,
              actualEmissionReduct: actualTimeline[2].total,
            },
          },
          startYear: mtgStartYear,
          unit: [GHGS.CH, GHGS.NO].includes(selectedGhg) ? selectedGhg : GHGS.CO,
        };
      }

      if (method === 'create') {
        uploadedMthFiles.forEach((file) => {
          payload.mitigationInfo.methodologyDocuments.push({ title: file.title, data: file.data });
        });

        uploadedRstFiles.forEach((file) => {
          payload.mitigationInfo.resultDocuments.push({ title: file.title, data: file.data });
        });
      } else if (method === 'update') {
        // Resolving Methodology Files

        storedMthFiles.forEach((file) => {
          if (!mthFilesToRemove.includes(file.key)) {
            payload.mitigationInfo.methodologyDocuments.push({
              createdTime: file.key,
              title: file.title,
              url: file.url,
            });
          }
        });

        uploadedMthFiles.forEach((file) => {
          payload.mitigationInfo.methodologyDocuments.push({ title: file.title, data: file.data });
        });

        // Resolving Result Files

        storedRstFiles.forEach((file) => {
          if (!rstFilesToRemove.includes(file.key)) {
            payload.mitigationInfo.resultDocuments.push({
              createdTime: file.key,
              title: file.title,
              url: file.url,
            });
          }
        });

        uploadedRstFiles.forEach((file) => {
          payload.mitigationInfo.resultDocuments.push({ title: file.title, data: file.data });
        });
      }

      let response: any;
      let achievementsSaved = true;

      if (method === 'create') {
        response = await post(
          'national/activities/add',
          processOptionalFields(payload, 'activity')
        );

        achievementsSaved = await resolveKPIAchievements(
          response.data.activityId,
          response.data.recordHash
        );
      } else if (method === 'update') {
        payload.activityId = entId;
        payload.recordHash = recordHash;
        response = await put(
          'national/activities/update',
          processOptionalFields(payload, 'activity')
        );

        achievementsSaved = await resolveKPIAchievements(entId, response.data.recordHash);
      }

      const successMsg =
        method === 'create' ? t('activityCreationSuccess') : t('activityUpdateSuccess');

      if (response.status === 200 || response.status === 201) {
        await new Promise((resolve) => {
          setTimeout(resolve, 500);
        });

        if (achievementsSaved) {
          message.open({
            type: 'success',
            content: successMsg,
            duration: 3,
            style: { textAlign: 'right', marginRight: 15, marginTop: 10 },
          });
        } else {
          showAchievementsNotSavedNotice();
        }
        // The activity is saved either way, so the form is left: saving it again from here
        // would add its new documents a second time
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
    } finally {
      setWaitingForBE(false);
      if (saved) {
        navigate('/activities');
      }
    }
  };

  // DB Queries

  const fetchConnectedParent = async () => {
    // ML - we no more interested with startYear, endYear, expectedTimeFrame from the Parent
    // we are getting these 3 fields directly from activity
    const tempMigratedData: ActivityMigratedData = {
      description: undefined,
      type: undefined,
      affSectors: undefined,
      affSubSectors: undefined,
      // startYear: undefined,
      // endYear: undefined,
      // expectedTimeFrame: undefined,
    };

    if (
      (parentType === 'action' || parentType === 'programme' || parentType === 'project') &&
      connectedParentId
    ) {
      try {
        const response: any = await get(`national/${parentType}s/${connectedParentId}`);

        if (parentType === 'action') {
          tempMigratedData.description = response.data.description;
          tempMigratedData.affSectors = response.data.sector ?? undefined;
          // tempMigratedData.startYear = response.data.startYear;
          tempMigratedData.type = response.data.type;
        } else if (parentType === 'programme') {
          tempMigratedData.description = response.data.description;
          tempMigratedData.affSectors = response.data.sector ?? undefined;
          tempMigratedData.affSubSectors = response.data.affectedSubSector;
          // tempMigratedData.startYear = response.data.startYear;
          tempMigratedData.type = response.data.type;
        } else {
          tempMigratedData.description = response.data.description;
          tempMigratedData.affSectors = response.data.sector ?? undefined;
          tempMigratedData.affSubSectors = response.data.programme?.affectedSubSector ?? [];
          // tempMigratedData.startYear = response.data.startYear;
          // tempMigratedData.endYear = response.data.endYear;
          // tempMigratedData.expectedTimeFrame = response.data.expectedTimeFrame;
          tempMigratedData.type = response.data.programme?.action?.type;
        }
        if (method === 'create') {
          // ML - we no longer want to setMtgStartYear with Parents. We will set setMtgStartYear when the user create the Activity
          // setMtgStartYear(response.data.startYear); //TODO: remvove after testing
        }
      } catch (error: any) {
        displayErrorMessage(error);
      } finally {
        setIsGasFlow(isGasFlowCheck(tempMigratedData.type));
        const adaptationFlow = isAdaptationFlowCheck(tempMigratedData.type);
        setIsAdaptationFlow(adaptationFlow);
        if (!adaptationFlow) {
          form.setFieldsValue(clearGgaFormValues);
        }
      }
    } else {
      setIsGasFlow(false);
      setIsAdaptationFlow(false);
      form.setFieldsValue(clearGgaFormValues);
    }
    setActivityMigratedData(tempMigratedData);
  };

  const fetchParentKPIData = async () => {
    if (typeof connectedParentId === 'undefined') {
      setInheritedKpiList([]);
    } else if (method !== 'view' && parentType && connectedParentId && shouldFetchParentKpi) {
      try {
        const response: any = await get(
          `national/kpis/entities/${parentType}/${connectedParentId}`
        );
        if (response.status === 200 || response.status === 201) {
          const tempInheritedKpiList: CreatedKpiData[] = [];
          let tempKpiCounter = kpiCounter;
          response.data.forEach((kpi: any) => {
            tempInheritedKpiList.push({
              index: tempKpiCounter,
              creator: kpi.creatorId,
              id: kpi.kpiId,
              name: kpi.name,
              unit: kpi.kpiUnit,
              ...kpiDetailsFromApi(kpi),
              achieved: 0,
              expected: parseFloat(kpi.expected ?? 0),
              kpiAction: KPIAction.NONE,
            });

            tempKpiCounter = tempKpiCounter + 1;
          });
          setKpiCounter(tempKpiCounter);
          setInheritedKpiList(tempInheritedKpiList);
        }
      } catch (error: any) {
        console.log(error, t('formHeader:kpiSearchFailed'));
      }
    }
  };

  const fetchNonValidatedParents = async () => {
    if (parentType === 'action' || parentType === 'programme' || parentType === 'project') {
      try {
        const payload = {
          sort: {
            key: `${parentType}Id`,
            order: 'ASC',
          },
        };

        let response: any;

        if (parentType !== 'action') {
          response = await post(`national/${parentType}s/query`, payload);
        } else {
          response = await get('national/actions/attach/query');
        }

        const tempParentData: ParentData[] = [];
        response.data.forEach((parent: any) => {
          tempParentData.push({
            id:
              parentType === 'action'
                ? parent.actionId
                : parentType === 'programme'
                ? parent.programmeId
                : parent.projectId,
            title: parent.title,
            hasChildProgrammes: parent.hasChildProgrammes ?? false,
          });
        });

        setParentList(tempParentData);
      } catch (error: any) {
        displayErrorMessage(error);
      }
    }
  };

  const fetchActivityData = async () => {
    if (method !== 'create' && entId) {
      let response: any;
      try {
        response = await get(`national/activities/${entId}`);

        if (response.status === 200 || response.status === 201) {
          const entityData: any = response.data;
          // Populating Action owned data fields
          form.setFieldsValue({
            title: entityData.title,
            description: entityData.description,
            status: entityData.status,
            measure: entityData.measure ?? undefined,
            nationalImplementingEntity: entityData.nationalImplementingEntity ?? undefined,
            internationalImplementingEntity:
              entityData.internationalImplementingEntity ?? undefined,
            nationalImplementingEntityOther:
              entityData.nationalImplementingEntityOther ?? undefined,
            internationalImplementingEntityOther:
              entityData.internationalImplementingEntityOther ?? undefined,
            anchoredInNationalStrategy: entityData.anchoredInNationalStrategy ?? undefined,
            meansOfImplementation: entityData.meansOfImplementation ?? undefined,
            technologyType: entityData.technologyType ?? undefined,
            etfDescription: entityData.etfDescription ?? undefined,
            comment: entityData.comment ?? undefined,
            ghgsAffected: entityData.ghgsAffected ?? undefined,
            achievedGHGReduction: entityData.achievedGHGReduction,
            achievedGHGReductionAlternate: entityData.achievedGHGReductionAlternate ?? undefined,
            expectedGHGReduction: entityData.expectedGHGReduction,
            recipientEntities: entityData.recipientEntities ?? [],
            // ML - we now get the startYear and endYear directly from activity
            startYear1: yearToFormValue(entityData.startYear),
            endYear1: yearToFormValue(entityData.endYear),
            expectedTimeFrame:
              entityData.expectedTimeFrame ??
              (isYearNotAvailable(entityData.startYear) || isYearNotAvailable(entityData.endYear)
                ? t('common:informationNotAvailable')
                : undefined),
            ipccSubSector: entityData.ipccSubSector ?? undefined,
            gipActivityCode: entityData.gipActivityCode ?? undefined,
            gipProjectCode: entityData.gipProjectCode ?? undefined,
            gipNppCode: entityData.gipNppCode ?? undefined,
            additionalFundingProposalNo: entityData.additionalFundingProposalNo ?? undefined,
            projectLocation: entityData.projectLocation ?? undefined,
            expectedUseImpactsResults: entityData.expectedUseImpactsResults ?? undefined,
            ggaThematicTargets: entityData.ggaThematicTargets ?? undefined,
            ggaDimensionalTargets: entityData.ggaDimensionalTargets ?? undefined,
            ggaDomains: entityData.ggaDomains ?? undefined,
            ggaPrioritySystems: entityData.ggaPrioritySystems ?? undefined,
          });

          // ML - Just to be safe - set the original startYear and endYear with the values from activity entity
          setStartYear(yearToFormValue(entityData.startYear));
          setEndYear(yearToFormValue(entityData.endYear));

          // Populating Mitigation data fields
          form.setFieldsValue({
            mtgMethodName: entityData.mitigationInfo?.mitigationMethodology ?? undefined,
            mtgMethodDesc: entityData.mitigationInfo?.mitigationMethodologyDescription ?? undefined,
            mtgCalculateEntity: entityData.mitigationInfo?.mitigationCalcEntity ?? undefined,
            mtgComments: entityData.mitigationInfo?.comments ?? undefined,
          });

          // Parent Data Update

          if (entityData.parentType) {
            form.setFieldsValue({
              parentType: entityData.parentType,
              parentId: entityData.parentId,
            });
            setParentType(entityData.parentType ?? undefined);
            setConnectedParentId(entityData.parentId ?? '');
          }

          if (entityData.achievedGHGReductionAlternate) {
            setIsAchievedAlternate(true);
          }

          // Setting validation status

          setIsValidated(entityData.validated ?? false);
          setRecordHash(entityData.recordHash);

          // Setting selected ghg

          setSelectedGhg(entityData.ghgsAffected ?? undefined);

          // Setting up uploaded files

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

          if (entityData.mitigationInfo?.methodologyDocuments?.length > 0) {
            const tempFiles: { key: string; title: string; url: string }[] = [];
            entityData.mitigationInfo?.methodologyDocuments.forEach((document: any) => {
              tempFiles.push({
                key: document.createdTime,
                title: document.title,
                url: document.url,
              });
            });
            setStoredMthFiles(tempFiles);
          }

          if (entityData.mitigationInfo?.resultDocuments?.length > 0) {
            const tempFiles: { key: string; title: string; url: string }[] = [];
            entityData.mitigationInfo?.resultDocuments.forEach((document: any) => {
              tempFiles.push({
                key: document.createdTime,
                title: document.title,
                url: document.url,
              });
            });
            setStoredRstFiles(tempFiles);
          }
        }
      } catch {
        navigate('/activities');
      }
      setIsSaveButtonDisabled(true);
    }
  };

  const fetchSupportData = async () => {
    if (method !== 'create') {
      try {
        const tempSupportData: SupportData[] = [];

        const payload = {
          filterAnd: [
            {
              key: 'activityId',
              operation: '=',
              value: entId,
            },
          ],
          sort: {
            key: 'supportId',
            order: 'ASC',
          },
        };

        const response: any = await post('national/supports/query', payload);

        response.data.forEach((sup: any, index: number) => {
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
      } catch {
        setSupportData([]);
      }
    }
  };

  const fetchCreatedKPIData = async () => {
    if (method !== 'create' && entId) {
      try {
        const response: any = await get(`national/kpis/entities/activity/${entId}`);
        if (response.status === 200 || response.status === 201) {
          const tempInheritedKpiList: CreatedKpiData[] = [];
          const tempOwnKpiList: CreatedKpiData[] = [];
          let tempKpiCounter = kpiCounter;
          response.data.forEach((kpi: any) => {
            const isOwn = kpi.creatorType === 'activity' && kpi.creatorId === entId;
            const report = achievementForForm(achievementFromApi(kpi, entId), isOwn);
            const item: CreatedKpiData = {
              index: tempKpiCounter,
              creator: kpi.creatorId,
              id: kpi.kpiId,
              name: kpi.name,
              unit: kpi.kpiUnit,
              ...kpiDetailsFromApi(kpi),
              // parent KPIs show 0 until reported; saved values (an empty one too) are kept
              achieved: report.achieved as number,
              additionalInfo: report.additionalInfo,
              reported: report.reported,
              expected: parseFloat(kpi.expected ?? 0),
              kpiAction: KPIAction.NONE,
            };
            (isOwn ? tempOwnKpiList : tempInheritedKpiList).push(item);

            tempKpiCounter = tempKpiCounter + 1;
          });
          setKpiCounter(tempKpiCounter);
          setInheritedKpiList(tempInheritedKpiList);
          setCreatedKpiList(tempOwnKpiList);
          setOwnKpisLoaded(true);
        }
      } catch (error: any) {
        console.log(error, t('formHeader:kpiSearchFailed'));
      }
    }
  };

  // ML we need a new function to set the startYear and mtgStartYear states when the user change the it on the form
  const handleStartYearChanges = (value: number | string | undefined) => {
    if (value === INFORMATION_NOT_AVAILABLE) {
      // No year: no mitigation timeline can be built for a new activity
      setStartYear(value);
      if (method === 'create') {
        setMtgStartYear(0);
      }
    } else if (value) {
      setStartYear(value);
      setMtgStartYear(value as number);
      // ML, we set the  mtgStartYear only when the user first create the activity record
      if (method === 'create') {
        setMtgStartYear(value as number);
      }
    }
  };

  // Dynamic Updates
  // KL - To toggle Achieved Alternate Checkbox
  const toggleAchievedAlternate = (e: CheckboxChangeEvent) => {
    if (!e.target.checked) {
      form.setFieldsValue({
        achievedGHGReductionAlternate: undefined,
      });
    }
    handleValuesChange();
    setIsAchievedAlternate(e.target.checked);
  };

  // Initializing mtg timeline data

  useEffect(() => {
    if (method === 'create') {
      form.setFieldsValue({
        gipActivityCode: ACTIVITY_GIP_PLACEHOLDER,
        gipProjectCode: ACTIVITY_GIP_PLACEHOLDER,
        gipNppCode: ACTIVITY_GIP_PLACEHOLDER,
        additionalFundingProposalNo: ACTIVITY_GIP_PLACEHOLDER,
      });
    }
  }, [method, form]);

  useEffect(() => {
    if (method === 'create') {
      setDefaultTimelineValues();
    } else {
      try {
        fetchMtgTimelineData();
      } catch (error) {
        console.error('Error fetching MTG timeline data:', error);
        setDefaultTimelineValues();
      }
    }
  }, [mtgStartYear, selectedGhg]);

  useEffect(() => {
    if (method === 'update' && mtgStartYear === 0 && typeof startYear1 === 'number') {
      setMtgStartYear(startYear1);
    }
  }, [selectedGhg]);

  // Tracking Parent selection

  useEffect(() => {
    fetchConnectedParent();
    fetchParentKPIData();
  }, [connectedParentId]);

  // Loading All Entities that can be parent on Parent Type select

  useEffect(() => {
    fetchNonValidatedParents();
  }, [parentType]);

  // Populating Form Migrated Fields, when migration data changes

  useEffect(() => {
    if (activityMigratedData) {
      form.setFieldsValue({
        parentDescription: activityMigratedData.description,
        supportType: activityMigratedData.type,
        sector: activityMigratedData.affSectors,
        affSubSectors: activityMigratedData.affSubSectors,
        // ML - again we do not want to set the activity form with these parent data
        //startYear: activityMigratedData.startYear,
        //endYear: activityMigratedData.endYear,
        //expectedTimeFrame: activityMigratedData.expectedTimeFrame,
      });
    }
  }, [activityMigratedData]);

  // Finding Achieved and Expected Emission Values

  useEffect(() => {
    if (expectedTimeline && expectedTimeline.length === 5) {
      const expectedValues = expectedTimeline[3].values;
      const mostRecentYearIndex = Math.max(0, Math.min(mtgRange, currentYear - mtgStartYear));

      let expectedValue = 0;

      for (let i = mostRecentYearIndex; i >= 0; i--) {
        if (expectedValues[i] !== 0) {
          expectedValue = expectedValues[i];
          break;
        }
      }

      form.setFieldsValue({
        expectedGHGReduction: expectedValue ?? 0,
      });
    }
  }, [expectedTimeline]);

  useEffect(() => {
    if (actualTimeline && actualTimeline.length === 3) {
      const actualValues = actualTimeline[2].values;
      const mostRecentYearIndex = Math.max(0, Math.min(mtgRange, currentYear - mtgStartYear));

      let actualValue = 0;

      for (let i = mostRecentYearIndex; i >= 0; i--) {
        if (actualValues[i] !== 0) {
          actualValue = actualValues[i];
          break;
        }
      }

      form.setFieldsValue({
        achievedGHGReduction: actualValue ?? 0,
      });
    }
  }, [actualTimeline]);

  // Init JOb

  useEffect(() => {
    Promise.all([
      // KPIs are part of the record's hash, so they are read after it: a change made in between
      // then shows up as a conflict instead of being lost
      fetchActivityData().then(() => fetchCreatedKPIData()),
      fetchSupportData(),
      fetchGwpSettings(),
    ]).then(() => {
      setIsFirstRenderDone(true);
    });
  }, []);

  // ML - let calculate expectedTimeFrame which is a new field in activity
  useEffect(() => {
    if (typeof startYear1 === 'number' && typeof endYear1 === 'number' && endYear1 >= startYear1) {
      form.setFieldsValue({
        expectedTimeFrame: endYear1 - startYear1,
      });
    } else if (startYear1 === INFORMATION_NOT_AVAILABLE || endYear1 === INFORMATION_NOT_AVAILABLE) {
      form.setFieldsValue({
        expectedTimeFrame: t('common:informationNotAvailable'),
      });
    } else {
      form.setFieldsValue({
        expectedTimeFrame: undefined,
      });
    }
  }, [startYear1, endYear1]);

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
        layout="vertical"
        onValuesChange={handleValuesChange}
      >
        {!waitingForBE && isFirstRenderDone ? (
          <div className="activity-form">
            <div className="form-section-card">
              <div className="form-section-header">{t('generalInfoTitle')}</div>
              {method !== 'create' && entId && (
                <EntityIdCard
                  calledIn="Activity"
                  entId={entId}
                  isValidated={isValidated}
                ></EntityIdCard>
              )}
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('activityTitle')}</label>}
                    name="title"
                    rules={[validation.required]}
                  >
                    <Input className="form-input-box" disabled={isView} />
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('activityDescTitle')}</label>}
                    name="description"
                    rules={[validation.required]}
                  >
                    <TextArea maxLength={250} rows={3} disabled={isView} />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('parentTypeTitle')}</label>}
                    name="parentType"
                    rules={method !== 'create' ? undefined : [validation.required]}
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={method === 'view'}
                      showSearch
                      onChange={handleParentTypeSelect}
                    >
                      {Object.values(ParentType).map((parent) => (
                        <Option key={parent} value={parent}>
                          {t(parent)}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('activityStatusTitle')}</label>}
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
                      {Object.values(ActivityStatus).map((status) => (
                        <Option key={status} value={status}>
                          {status}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('gipActivityCodeTitle')}</label>}
                    name="gipActivityCode"
                    rules={[validation.required]}
                  >
                    <Input className="form-input-box" disabled={isView} />
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('gipProjectCodeTitle')}</label>}
                    name="gipProjectCode"
                    rules={[validation.required]}
                  >
                    <Input className="form-input-box" disabled={isView} />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('gipNppCodeTitle')}</label>}
                    name="gipNppCode"
                    rules={[validation.required]}
                  >
                    <Input className="form-input-box" disabled={isView} />
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('additionalFundingProposalNoTitle')}
                      </label>
                    }
                    name="additionalFundingProposalNo"
                    rules={[validation.required]}
                  >
                    <Input className="form-input-box" disabled={isView} />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={<label className="form-item-header">{t('projectLocationTitle')}</label>}
                    name="projectLocation"
                    rules={[validation.required]}
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      {Object.values(ProjectLocation).map((location) => (
                        <Option key={location} value={location}>
                          {location}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
              {parentType ? (
                <Row gutter={gutterSize}>
                  <Col {...halfColumnBps}>
                    <Form.Item
                      label={
                        <label className="form-item-header">
                          {`${t('selectParentTitle')} ${t(parentType)}`}
                        </label>
                      }
                      name="parentId"
                      // rules={method !== 'create' ? undefined : [validation.required]}
                    >
                      <Select
                        size={'large'}
                        style={{ fontSize: inputFontSize }}
                        allowClear
                        disabled={method === 'view'}
                        showSearch
                        onChange={handleParentIdSelect}
                      >
                        {parentList.map((parent) => (
                          <Option
                            key={parent.id}
                            value={parent.id}
                            disabled={parent.hasChildProgrammes}
                          >
                            <span
                              style={{ color: parent.hasChildProgrammes ? '#ff4d4f' : 'inherit' }}
                            >
                              {parent.hasChildProgrammes
                                ? `${parent.id} : Attached to Programmes`
                                : `${parent.id} - ${parent.title}`}
                            </span>
                          </Option>
                        ))}
                        <Option key={0} value={''}>
                          <span style={{ color: 'inherit' }}>None</span>
                        </Option>
                      </Select>
                    </Form.Item>
                  </Col>
                  <Col {...halfColumnBps}>
                    <Form.Item
                      label={
                        <label className="form-item-header">
                          {`${t('parentDescTitle')} ${t(parentType)}`}
                        </label>
                      }
                      name="parentDescription"
                    >
                      <TextArea maxLength={250} rows={3} disabled />
                    </Form.Item>
                  </Col>
                </Row>
              ) : null}
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('natImplementerActivityHeader')}
                      </label>
                    }
                    name="nationalImplementingEntity"
                  >
                    <Select
                      optionFilterProp="children"
                      mode="multiple"
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      {natImplementorOptions.map((option) => (
                        <Option key={option.value} value={option.value}>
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
                        {t('intImplementerActivityHeader')}
                      </label>
                    }
                    name="internationalImplementingEntity"
                  >
                    <Select
                      optionFilterProp="children"
                      mode="multiple"
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      {intImplementorOptions.map((option) => (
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
                  <OtherSpecify
                    valueName="nationalImplementingEntity"
                    textName="nationalImplementingEntityOther"
                    isView={isView}
                  />
                </Col>
                <Col {...halfColumnBps}>
                  <OtherSpecify
                    valueName="internationalImplementingEntity"
                    textName="internationalImplementingEntityOther"
                    isView={isView}
                  />
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('formHeader:recipientEntityHeader')}
                      </label>
                    }
                    name="recipientEntities"
                    rules={[validation.required]}
                  >
                    <Select
                      optionFilterProp="children"
                      mode="multiple"
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      disabled={isView}
                      showSearch
                    >
                      {recipientOptions.map((option) => (
                        <Option key={option.value} value={option.value}>
                          {option.label}
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">{t('formHeader:supportTypeTitle')}</label>
                    }
                    name="supportType"
                  >
                    <Select size="large" style={{ fontSize: inputFontSize }} disabled></Select>
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Row gutter={gutterSize}>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">
                            {t('formHeader:sectorsAffectedHeader')}
                          </label>
                        }
                        name="sector"
                      >
                        <Select size="large" style={{ fontSize: inputFontSize }} disabled></Select>
                      </Form.Item>
                    </Col>
                    {(parentType === 'programme' || parentType === 'project') && (
                      <Col {...halfColumnBps}>
                        <Form.Item
                          label={
                            <label className="form-item-header">
                              {t('formHeader:subSectorsAffectedHeader')}
                            </label>
                          }
                          name="affSubSectors"
                        >
                          <Select
                            mode="multiple"
                            size="large"
                            style={{ fontSize: inputFontSize }}
                            disabled
                          ></Select>
                        </Form.Item>
                      </Col>
                    )}
                    {isGasFlow && (
                      <Col {...halfColumnBps}>
                        <Form.Item
                          label={
                            <label className="form-item-header">
                              {t('formHeader:ipccSubSectorHeader')}
                            </label>
                          }
                          name="ipccSubSector"
                          rules={isGasFlow ? [validation.required] : []}
                        >
                          <Select
                            showSearch
                            size="large"
                            style={{ fontSize: inputFontSize }}
                            disabled={isView}
                          >
                            {Object.entries(IpccSubSector).map((ipccSubSector) => {
                              return (
                                <Option key={ipccSubSector[0]} value={ipccSubSector[1]}>
                                  {ipccSubSector[1]}
                                </Option>
                              );
                            })}
                          </Select>
                        </Form.Item>
                      </Col>
                    )}
                  </Row>
                </Col>
                <Col {...halfColumnBps}>
                  <Row gutter={gutterSize}>
                    {/* ML - since we now want users to select a startYear and endYear no matter of the parentType - we also add expectedTimeFrame which is calculated*/}
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">
                            {t('formHeader:startYearTitle')}
                          </label>
                        }
                        name="startYear1"
                        rules={[
                          validation.required,
                          ({ getFieldValue }) => ({
                            // eslint-disable-next-line no-unused-vars
                            validator(_, value) {
                              if (
                                isYearNotAvailable(value) ||
                                isYearNotAvailable(getFieldValue('endYear1')) ||
                                getFieldValue('endYear1') >= value
                              ) {
                                return Promise.resolve();
                              }
                              return Promise.reject('Cannot be greater than End Year!');
                            },
                          }),
                        ]}
                        dependencies={['endYear1']}
                      >
                        <Select
                          size="large"
                          style={{ fontSize: inputFontSize }}
                          allowClear
                          disabled={isView}
                          showSearch
                          onChange={(value) => {
                            handleStartYearChanges(value);
                          }}
                        >
                          <Option key={INFORMATION_NOT_AVAILABLE} value={INFORMATION_NOT_AVAILABLE}>
                            {t('common:informationNotAvailable')}
                          </Option>
                          {yearsList.slice(1).map((year) => (
                            <Option key={year} value={year}>
                              {year}
                            </Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">{t('formHeader:endYearTitle')}</label>
                        }
                        name="endYear1"
                        rules={[
                          validation.required,
                          ({ getFieldValue }) => ({
                            // eslint-disable-next-line no-unused-vars
                            validator(_, value) {
                              if (
                                isYearNotAvailable(value) ||
                                isYearNotAvailable(getFieldValue('startYear1')) ||
                                getFieldValue('startYear1') <= value
                              ) {
                                return Promise.resolve();
                              }
                              return Promise.reject('Cannot be lower than Start Year!');
                            },
                          }),
                        ]}
                        dependencies={['startYear1']}
                      >
                        <Select
                          size="large"
                          style={{ fontSize: inputFontSize }}
                          allowClear
                          disabled={isView}
                          showSearch
                          onChange={(value) => {
                            setEndYear(value);
                          }}
                        >
                          <Option key={INFORMATION_NOT_AVAILABLE} value={INFORMATION_NOT_AVAILABLE}>
                            {t('common:informationNotAvailable')}
                          </Option>
                          {yearsList.slice(1).map((year) => (
                            <Option key={year} value={year}>
                              {year}
                            </Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">
                            {t('formHeader:timeFrameHeader')}
                          </label>
                        }
                        name="expectedTimeFrame"
                      >
                        <Input className="form-input-box" disabled />
                      </Form.Item>
                    </Col>
                  </Row>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                {isGasFlow && (
                  <Col {...halfColumnBps}>
                    <Form.Item
                      label={
                        <label className="form-item-header">{t('formHeader:measuresTitle')}</label>
                      }
                      name="measure"
                    >
                      <Select
                        size="large"
                        style={{ fontSize: inputFontSize }}
                        allowClear
                        disabled={isView}
                        showSearch
                      >
                        {Object.values(Measure).map((measure) => (
                          <Option key={measure} value={measure}>
                            {measure}
                          </Option>
                        ))}
                      </Select>
                    </Form.Item>
                  </Col>
                )}
                {parentType === 'project' && (
                  <Col {...halfColumnBps}>
                    <Form.Item
                      label={
                        <label className="form-item-header">
                          {t('formHeader:timeFrameHeader')}
                        </label>
                      }
                      name="expectedTimeFrame"
                    >
                      <Input className="form-input-box" disabled />
                    </Form.Item>
                  </Col>
                )}
              </Row>
              <Row gutter={gutterSize}>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">{t('formHeader:natAnchorHeader')}</label>
                    }
                    name="anchoredInNationalStrategy"
                  >
                    <Select
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      <Option key={'yes'} value={true}>
                        {'Yes'}
                      </Option>
                      <Option key={'no'} value={false}>
                        {'No'}
                      </Option>
                    </Select>
                  </Form.Item>
                </Col>
                <Col {...halfColumnBps}>
                  <Form.Item
                    label={
                      <label className="form-item-header">{t('formHeader:implMeansTitle')}</label>
                    }
                    name="meansOfImplementation"
                  >
                    <Select
                      size={'large'}
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      {Object.values(ImplMeans).map((mean) => (
                        <Option key={mean} value={mean}>
                          {mean}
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
                      <label className="form-item-header">{t('formHeader:techTypeTitle')}</label>
                    }
                    name="technologyType"
                  >
                    <Select
                      optionFilterProp="children"
                      size="large"
                      style={{ fontSize: inputFontSize }}
                      allowClear
                      disabled={isView}
                      showSearch
                    >
                      {technologyTypeOptions.map((option) => (
                        <Option key={option.value} value={option.value}>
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
                        {t('formHeader:additionalInfoTitle')}
                      </label>
                    }
                    name="etfDescription"
                  >
                    <TextArea maxLength={250} rows={3} disabled={isView} />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={gutterSize}>
                <Col span={24}>
                  <Form.Item
                    label={
                      <label className="form-item-header">
                        {t('expectedUseImpactsResultsTitle')}
                      </label>
                    }
                    name="expectedUseImpactsResults"
                    rules={[validation.required]}
                  >
                    <TextArea rows={4} disabled={isView} />
                  </Form.Item>
                </Col>
              </Row>
              {/* No preserve={false} on these fields: their values are loaded before the section
                  mounts, and unmounting a non-preserved field clears its value. They are cleared
                  explicitly (clearGgaFormValues) when the parent is not an adaptation-flow type. */}
              {isAdaptationFlow && (
                <>
                  <div className="form-section-sub-header">{t('adaptationBenefitsTitle')}</div>
                  <Row gutter={gutterSize}>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">{t('ggaThematicTargetsTitle')}</label>
                        }
                        name="ggaThematicTargets"
                        rules={isAdaptationFlow ? [validation.required] : []}
                      >
                        <Select
                          mode="multiple"
                          size="large"
                          style={{ fontSize: inputFontSize }}
                          disabled={isView}
                          showSearch
                        >
                          {Object.values(GgaThematicTarget).map((value) => (
                            <Option key={value} value={value}>
                              {value}
                            </Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">
                            {t('ggaDimensionalTargetsTitle')}
                          </label>
                        }
                        name="ggaDimensionalTargets"
                        rules={isAdaptationFlow ? [validation.required] : []}
                      >
                        <Select
                          mode="multiple"
                          size="large"
                          style={{ fontSize: inputFontSize }}
                          disabled={isView}
                          showSearch
                        >
                          {Object.values(GgaDimensionalTarget).map((value) => (
                            <Option key={value} value={value}>
                              {value}
                            </Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={gutterSize}>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={<label className="form-item-header">{t('ggaDomainsTitle')}</label>}
                        name="ggaDomains"
                        rules={isAdaptationFlow ? [validation.required] : []}
                      >
                        <Select
                          mode="multiple"
                          size="large"
                          style={{ fontSize: inputFontSize }}
                          disabled={isView}
                          showSearch
                        >
                          {Object.values(GgaDomain).map((value) => (
                            <Option key={value} value={value}>
                              {value}
                            </Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">{t('ggaPrioritySystemsTitle')}</label>
                        }
                        name="ggaPrioritySystems"
                        rules={isAdaptationFlow ? [validation.required] : []}
                      >
                        <Select
                          mode="multiple"
                          size="large"
                          style={{ fontSize: inputFontSize }}
                          disabled={isView}
                          showSearch
                        >
                          {Object.values(GgaPrioritySystem).map((value) => (
                            <Option key={value} value={value}>
                              {value}
                            </Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>
                  </Row>
                </>
              )}
              <div className="form-section-sub-header">{t('formHeader:documentsHeader')}</div>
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
              <Row gutter={gutterSize}>
                <Col span={24}>
                  <Form.Item
                    label={<label className="form-item-header">{t('activityCommentsTitle')}</label>}
                    name="comment"
                  >
                    <TextArea rows={3} disabled={isView} />
                  </Form.Item>
                </Col>
              </Row>
              {isGasFlow && (
                <>
                  <div className="form-section-header">
                    {t('formHeader:activityResultsInfoTitle')}
                  </div>
                  <div className="form-section-sub-header">{t('formHeader:emissionInfoTitle')}</div>
                  <Row gutter={gutterSize}>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">{t('formHeader:ghgAffected')}</label>
                        }
                        name="ghgsAffected"
                        rules={[validation.required]}
                      >
                        <Select
                          size="large"
                          style={{ fontSize: inputFontSize }}
                          allowClear
                          disabled={method === 'view'}
                          showSearch
                          onChange={(value: GHGS) => setSelectedGhg(value)}
                        >
                          {Object.values(GHGS)
                            .filter((ghg) => ghg !== GHGS.COE)
                            .map((ghg) => (
                              <Option key={ghg} value={ghg}>
                                {ghg}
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
                          <label className="form-item-header">{t('formHeader:achieved')}</label>
                        }
                        name="achievedGHGReduction"
                      >
                        <Input type="number" className="form-input-box" disabled />
                      </Form.Item>
                    </Col>
                    <Col {...halfColumnBps}>
                      <Form.Item
                        label={
                          <label className="form-item-header">{t('formHeader:expected')}</label>
                        }
                        name="expectedGHGReduction"
                      >
                        <Input type="number" className="form-input-box" disabled />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={gutterSize}>
                    <Col {...halfColumnBps} style={{ paddingRight: '10px' }}>
                      <Form.Item
                        label={
                          <label className="form-item-header">{t('formHeader:achievedAlt')}</label>
                        }
                        name="achievedGHGReductionAlternate"
                        className="form-item-checkbox-input"
                      >
                        <Input
                          addonBefore={
                            <Checkbox
                              onChange={toggleAchievedAlternate}
                              disabled={isView}
                              checked={isAchievedAlternate}
                            />
                          }
                          type="text"
                          className="form-input-box"
                          disabled={!isAchievedAlternate || isView}
                          size="large"
                          maxLength={30}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </>
              )}
              {(inheritedKpiList.length > 0 ||
                createdKpiList.length > 0 ||
                newKpiList.length > 0 ||
                !isView) && (
                <div className="form-section-sub-header">{t('formHeader:kpiInfoTitle')}</div>
              )}
              {inheritedKpiList.length > 0 && (
                <div className="kpi-group-header">{t('formHeader:kpiFromParentTitle')}</div>
              )}
              {method === 'view'
                ? inheritedKpiList.map((inheritedKPI: CreatedKpiData) => (
                    <ViewKpi
                      key={inheritedKPI.index}
                      index={inheritedKPI.index}
                      inherited={true}
                      headerNames={kpiHeaderNames}
                      kpi={inheritedKPI}
                      callingEntityId={entId}
                      ownerEntityId={inheritedKPI.creator}
                      showAdditionalInfo={true}
                    ></ViewKpi>
                  ))
                : inheritedKpiList.map((inheritedKPI: CreatedKpiData) => (
                    <EditKpi
                      key={inheritedKPI.index}
                      index={inheritedKPI.index}
                      form={form}
                      rules={[validation.required]}
                      isFromActivity={true}
                      headerNames={kpiHeaderNames}
                      kpi={inheritedKPI}
                      updateKPI={updateKPI}
                    ></EditKpi>
                  ))}
              {(createdKpiList.length > 0 || newKpiList.length > 0 || !isView) && (
                <div className="kpi-group-header">{t('formHeader:kpiActivityOwnTitle')}</div>
              )}
              {method === 'view'
                ? createdKpiList.map((ownKPI: CreatedKpiData) => (
                    <ViewKpi
                      key={ownKPI.index}
                      index={ownKPI.index}
                      inherited={false}
                      headerNames={kpiHeaderNames}
                      kpi={ownKPI}
                      callingEntityId={entId}
                      ownerEntityId={entId}
                      showAdditionalInfo={true}
                    ></ViewKpi>
                  ))
                : createdKpiList.map((ownKPI: CreatedKpiData) => (
                    <EditKpi
                      key={ownKPI.index}
                      index={ownKPI.index}
                      form={form}
                      rules={[validation.required]}
                      isFromActivity={false}
                      activityOwned={true}
                      headerNames={kpiHeaderNames}
                      kpi={ownKPI}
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
                  activityOwned={true}
                  headerNames={kpiHeaderNames}
                  updateKPI={updateKPI}
                  removeKPI={removeKPI}
                ></NewKpi>
              ))}
              {!isView && (
                <Row justify={'space-between'}>
                  <Col span={2}>
                    <Button
                      icon={<PlusCircleOutlined style={{ color: '#3A3541' }} />}
                      className="create-kpi-button"
                      onClick={createKPI}
                    >
                      <span className="kpi-add-text">{t('entityAction:addKPI')}</span>
                    </Button>
                  </Col>
                  <Col span={20}>
                    <InfoKpi />
                  </Col>
                </Row>
              )}
            </div>
            {method !== 'create' && (
              <div className="form-section-card">
                <Row>
                  <Col span={6}>
                    <div className="form-section-header">{t('supportTableHeader')}</div>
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
                      emptyMessage={t('noSupportsMessage')}
                    />
                  </Col>
                </Row>
              </div>
            )}
            {isGasFlow && (
              <div className="form-section-card">
                <div className="form-section-header">{t('mtgInfoTitle')}</div>
                <Row gutter={gutterSize}>
                  <Col {...mtgHalfColumnBps}>
                    <Form.Item
                      label={<label className="form-item-header">{t('mtgMethodName')}</label>}
                      name="mtgMethodName"
                    >
                      <Input className="form-input-box" disabled={isView} />
                    </Form.Item>
                  </Col>
                  <Col {...mtgHalfColumnBps}>
                    <Form.Item
                      label={<label className="form-item-header">{t('mtgDocUploadOne')}</label>}
                    >
                      <UploadFileGrid
                        isSingleColumn={true}
                        usedIn={method}
                        buttonText={t('entityAction:upload')}
                        storedFiles={storedMthFiles}
                        uploadedFiles={uploadedMthFiles}
                        setUploadedFiles={setUploadedMthFiles}
                        removedFiles={mthFilesToRemove}
                        setRemovedFiles={setMthFilesToRemove}
                        setIsSaveButtonDisabled={setIsSaveButtonDisabled}
                      ></UploadFileGrid>
                    </Form.Item>
                  </Col>
                </Row>
                <Row gutter={gutterSize}>
                  <Col {...mtgHalfColumnBps}>
                    <Form.Item
                      label={<label className="form-item-header">{t('mtgDescTitle')}</label>}
                      name="mtgMethodDesc"
                    >
                      <TextArea rows={3} disabled={isView} />
                    </Form.Item>
                  </Col>
                  <Col {...mtgHalfColumnBps}>
                    <Form.Item
                      label={<label className="form-item-header">{t('mtgDocUploadTwo')}</label>}
                    >
                      <UploadFileGrid
                        isSingleColumn={true}
                        usedIn={method}
                        buttonText={t('entityAction:upload')}
                        storedFiles={storedRstFiles}
                        uploadedFiles={uploadedRstFiles}
                        setUploadedFiles={setUploadedRstFiles}
                        removedFiles={rstFilesToRemove}
                        setRemovedFiles={setRstFilesToRemove}
                        setIsSaveButtonDisabled={setIsSaveButtonDisabled}
                      ></UploadFileGrid>
                    </Form.Item>
                  </Col>
                </Row>
                <Row gutter={gutterSize}>
                  <Col {...mtgHalfColumnBps}>
                    <Form.Item
                      label={
                        <label className="form-item-header">{t('mtgCalculateEntityTitle')}</label>
                      }
                      name="mtgCalculateEntity"
                    >
                      <Input className="form-input-box" disabled={isView} />
                    </Form.Item>
                  </Col>
                </Row>
                <Row gutter={gutterSize}>
                  <Col span={24}>
                    <Form.Item
                      label={<label className="form-item-header">{t('mtgComments')}</label>}
                      name="mtgComments"
                    >
                      <TextArea rows={3} disabled={isView} />
                    </Form.Item>
                  </Col>
                </Row>
              </div>
            )}
            {isGasFlow && mtgStartYear && selectedGhg ? (
              <div className="form-section-card">
                <Row>
                  <Col {...mtgTableHeaderBps} style={{ paddingTop: '6px' }}>
                    <div className="form-section-header">{t('mitigationTimelineTitle')}</div>
                  </Col>
                  <Col {...mtgSaveButtonBps}>
                    {method === 'update' && (
                      <Button
                        type="primary"
                        size="large"
                        block
                        onClick={() => {
                          updateMtgTimeline();
                        }}
                        disabled={!isMtgButtonEnabled || isSavingMtg}
                      >
                        {t('entityAction:update')}
                      </Button>
                    )}
                  </Col>
                </Row>
                <Row>
                  <Col span={24}>
                    <TimelineTable
                      expectedTimeline={expectedTimeline}
                      actualTimeline={actualTimeline}
                      loading={false}
                      method={method}
                      mtgStartYear={mtgStartYear}
                      mtgRange={mtgRange}
                      onValueEnter={onMtgValueEnter}
                      t={t}
                    />
                  </Col>
                </Row>
              </div>
            ) : isGasFlow && selectedGhg ? (
              <div className="form-section-card">
                <div className="form-section-header">{t('mitigationTimelineTitle')}</div>
                <div
                  style={{ color: '#3A3541', opacity: 0.6, fontSize: '13px', marginTop: '10px' }}
                >
                  {t('mitigationTimelineNeedsYears')}
                </div>
              </div>
            ) : null}
            {method !== 'create' && (
              <div className="form-section-timelineCard">
                <div className="form-section-header">{t('formHeader:updatesInfoTitle')}</div>
                <UpdatesTimeline recordType={'activity'} recordId={entId} />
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
                      navigate('/activities');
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
                      navigate('/activities');
                    }}
                  >
                    {t('entityAction:back')}
                  </Button>
                </Col>
                {ability.can(Action.Validate, ActivityEntity) && (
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
                      navigate('/activities');
                    }}
                  >
                    {t('entityAction:cancel')}
                  </Button>
                </Col>
                {ability.can(Action.Delete, ActivityEntity) && (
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

export default ActivityForm;
