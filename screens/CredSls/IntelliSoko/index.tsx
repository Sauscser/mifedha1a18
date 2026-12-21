import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { generateClient } from 'aws-amplify/api';
import { fetchUserAttributes, getCurrentUser } from 'aws-amplify/auth';
import { Observable } from 'zen-observable-ts';
import uuid from 'react-native-uuid';
import { convertForeignToChf, countryToCurrency, formatAmountSync } from '../../../src/utils/exchange';
import { nationalityToCode } from '../../../src/utils/nationalityToCode';
import { saveBusinessPerformanceEntry } from '../../../src/utils/businessPerformance';
import { calculateIntelliSokoScenarioFee } from '../../../src/utils/intelliSokoBilling';
import {
  allocateIntelliSokoSharedCost,
  calculateIntelliSokoBatchProfit,
  calculateIntelliSokoScenarioProfit,
} from '../../../src/utils/intelliSokoProfit';
import { aggregateIntelliSokoRecordedSales } from '../../../src/utils/intelliSokoSales';
import {
  forecastIntelliSokoDemand,
  forecastIntelliSokoScenarioDemand,
  isIntelliSokoStockRecorded,
} from '../../../src/utils/intelliSokoForecast';
import {
  calculateIntelliSokoDemandMultiplier,
  estimateIntelliSokoPriceResponse,
  getIntelliSokoRecordedSaleUnitPrice,
  INTELLISOKO_FALLBACK_PRICE_ELASTICITIES,
} from '../../../src/utils/intelliSokoScenario';
import {
  biznasByCreatorEmail,
  getSokoAd,
  listBiznas,
  listSokoAds,
  listBusinessPerformanceRecords,
  listIntelliSokoSessions,
  listIntelliSokoBatches,
  listIntelliSokoSaleEvents,
  listIntelliSokoOfflineQueues,
  listIntelliSokoRecommendations,
  listIntelliSokoScenarioRuns,
  listIntelliSokoBatchOutcomes,
  listIntelliSokoSellerMemories,
  businessOrganizationsByCreator,
  getBusinessOrganization,
  getSMAccount,
  listExRates,
} from '../../../src/graphql/queries';
import {
  onCreateBusinessPerformanceRecord,
  onUpdateBusinessPerformanceRecord,
  onDeleteBusinessPerformanceRecord,
} from '../../../src/graphql/subscriptions';
import { intelliSokoTranslations } from './translation';
import {
  createIntelliSokoSession,
  deleteIntelliSokoSession,
  updateIntelliSokoSession,
  createIntelliSokoBatch,
  deleteIntelliSokoBatch,
  updateIntelliSokoBatch,
  createIntelliSokoSaleEvent,
  deleteIntelliSokoSaleEvent,
  createIntelliSokoRecommendation,
  deleteIntelliSokoRecommendation,
  updateIntelliSokoRecommendation,
  deleteIntelliSokoScenarioRun,
  createIntelliSokoBatchOutcome,
  deleteIntelliSokoBatchOutcome,
  createIntelliSokoSellerMemory,
  deleteIntelliSokoSellerMemory,
  createIntelliSokoOfflineQueue,
  updateIntelliSokoOfflineQueue,
  deleteIntelliSokoOfflineQueue,
  updateSokoAd,
} from '../../../src/graphql/mutations';

const client = generateClient();
const INTELLISOKO_FEE_COMPANY_QUERY = /* GraphQL */ `
  query IntelliSokoFeeCompany($AdminId: String!) {
    getCompany(AdminId: $AdminId) {
      AdminId
      intelliSokoFee
      companyEarningBal
      companyEarning
    }
  }
`;
const INTELLISOKO_FEE_BIZNA_QUERY = /* GraphQL */ `
  query IntelliSokoFeeBizna($BusKntct: String!) {
    getBizna(BusKntct: $BusKntct) {
      BusKntct
      busName
      earningsBal
      netEarnings
    }
  }
`;
const INTELLISOKO_FEE_PERSONAL_QUERY = /* GraphQL */ `
  query IntelliSokoFeePersonal($awsemail: String!) {
    getSMAccount(awsemail: $awsemail) {
      awsemail
      balance
    }
  }
`;
const INTELLISOKO_FEE_UPDATE_BIZNA = /* GraphQL */ `
  mutation IntelliSokoFeeUpdateBizna($input: UpdateBiznaInput!, $condition: ModelBiznaConditionInput) {
    updateBizna(input: $input, condition: $condition) {
      BusKntct
      earningsBal
      netEarnings
    }
  }
`;
const INTELLISOKO_FEE_UPDATE_PERSONAL = /* GraphQL */ `
  mutation IntelliSokoFeeUpdatePersonal($input: UpdateSMAccountInput!, $condition: ModelSMAccountConditionInput) {
    updateSMAccount(input: $input, condition: $condition) {
      awsemail
      balance
    }
  }
`;
const INTELLISOKO_FEE_UPDATE_COMPANY = /* GraphQL */ `
  mutation IntelliSokoFeeUpdateCompany($input: UpdateCompanyInput!, $condition: ModelCompanyConditionInput) {
    updateCompany(input: $input, condition: $condition) {
      AdminId
      companyEarningBal
      companyEarning
    }
  }
`;

const styles = {
  page: { flex: 1, backgroundColor: '#f4f7f9' },
  content: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '800' as const, color: '#17324d', marginBottom: 4 },
  subtitle: { color: '#5d6d7a', lineHeight: 20, marginBottom: 16 },
  panel: { backgroundColor: '#fff', borderRadius: 8, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#dde7ed' },
  panelTitle: { fontSize: 16, fontWeight: '800' as const, color: '#17324d', marginBottom: 10 },
  label: { color: '#425466', fontWeight: '700' as const, marginTop: 8, marginBottom: 5 },
  input: { borderWidth: 1, borderColor: '#b8c7d1', borderRadius: 7, paddingHorizontal: 10, paddingVertical: 9, color: '#222', fontWeight: '700' as const, backgroundColor: '#fff' },
  button: { borderRadius: 7, paddingVertical: 11, alignItems: 'center' as const, marginTop: 10 },
  buttonText: { color: '#fff', fontWeight: '800' as const },
  chip: { borderRadius: 7, borderWidth: 1, borderColor: '#b8c7d1', backgroundColor: '#eef3f6', paddingHorizontal: 10, paddingVertical: 8, marginRight: 8, marginBottom: 8 },
  chipActive: { backgroundColor: '#1678b9', borderColor: '#1678b9' },
  chipText: { color: '#243a4a', fontWeight: '700' as const },
  chipTextActive: { color: '#fff' },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, flexWrap: 'wrap' as const },
  metric: { flexGrow: 1, minWidth: 145, backgroundColor: '#f7fafb', borderWidth: 1, borderColor: '#e2eaef', borderRadius: 7, padding: 10, marginRight: 8, marginBottom: 8 },
  metricValue: { fontSize: 17, fontWeight: '800' as const, color: '#17324d', marginTop: 3 },
  note: { color: '#425466', lineHeight: 19 },
  guidePanel: { backgroundColor: '#edf7fc', borderColor: '#91c8e7' },
  guideStep: { color: '#1678b9', fontWeight: '800' as const, marginBottom: 8 },
  scenarioCard: { backgroundColor: '#f7fafb', borderWidth: 1, borderColor: '#e2eaef', borderRadius: 8, padding: 12, marginTop: 10 },
  scenarioTrack: { height: 34, borderRadius: 6, overflow: 'hidden' as const, marginTop: 12, marginBottom: 4, position: 'relative' as const, backgroundColor: '#e8eef1' },
  scenarioDanger: { position: 'absolute' as const, top: 0, bottom: 0, backgroundColor: '#f4c7c3' },
  scenarioSafe: { position: 'absolute' as const, top: 0, bottom: 0, backgroundColor: '#cdebd6' },
  scenarioThreshold: { position: 'absolute' as const, top: 0, bottom: 0, width: 2, backgroundColor: '#8a3128' },
  scenarioCurrentReference: { position: 'absolute' as const, top: 0, bottom: 0, width: 2, backgroundColor: '#344054', marginLeft: -1 },
  scenarioTestPrice: { position: 'absolute' as const, top: 0, bottom: 0, width: 8, backgroundColor: '#1678b9', marginLeft: -4 },
  scenarioMarkerLabel: { fontSize: 11, color: '#425466', marginTop: 6 },
};

type ScenarioPriceBarProps = {
  price: number;
  currentPrice: number;
  lowPrice: number;
  highPrice: number;
  lowPriceLabel: string;
  currentPriceLabel: string;
  testPriceLabel: string;
  highPriceLabel: string;
  formatCurrency: (amount: number) => string;
  onPriceChange: (price: number) => void;
  disabled?: boolean;
};

const ScenarioPriceBar = ({
  price,
  currentPrice,
  lowPrice,
  highPrice,
  lowPriceLabel,
  currentPriceLabel,
  testPriceLabel,
  highPriceLabel,
  formatCurrency,
  onPriceChange,
  disabled = false,
}: ScenarioPriceBarProps) => {
  const [width, setWidth] = useState(0);
  const [lockedMaximum, setLockedMaximum] = useState<number | null>(null);
  const minimum = 0.01;
  const maximum = Math.max(highPrice * 1.5, lowPrice * 1.5, 1);
  const displayMaximum = lockedMaximum ?? maximum;
  const positionFor = (value: number) => (
    Math.min(1, Math.max(0, (value - minimum) / (displayMaximum - minimum))) * width
  );
  const changePriceAt = (locationX: number, domainMaximum = displayMaximum) => {
    if (width <= 0) return;
    const ratio = Math.min(1, Math.max(0, locationX / width));
    onPriceChange(Number((minimum + ratio * (domainMaximum - minimum)).toFixed(2)));
  };
  const lowPosition = positionFor(lowPrice);
  const highPosition = positionFor(highPrice);
  const currentPosition = positionFor(currentPrice);
  const testPricePosition = positionFor(price);

  return (
    <>
      <View
        style={styles.scenarioTrack}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !disabled}
        onMoveShouldSetResponder={() => !disabled}
        onResponderGrant={event => {
          setLockedMaximum(maximum);
          changePriceAt(event.nativeEvent.locationX, maximum);
        }}
        onResponderMove={event => changePriceAt(event.nativeEvent.locationX)}
        onResponderRelease={() => setLockedMaximum(null)}
        onResponderTerminate={() => setLockedMaximum(null)}
        accessibilityRole="adjustable"
        accessibilityLabel={`Selling price ${formatCurrency(price)}`}
      >
        <View pointerEvents="none" style={[styles.scenarioDanger, { left: 0, width: lowPosition }]} />
        <View pointerEvents="none" style={[styles.scenarioSafe, { left: lowPosition, width: Math.max(0, highPosition - lowPosition) }]} />
        <View pointerEvents="none" style={[styles.scenarioDanger, { left: highPosition, right: 0 }]} />
        <View pointerEvents="none" style={[styles.scenarioThreshold, { left: lowPosition }]} />
        <View pointerEvents="none" style={[styles.scenarioThreshold, { left: highPosition }]} />
        <View pointerEvents="none" style={[styles.scenarioTestPrice, { left: testPricePosition }]} />
        <View pointerEvents="none" style={[styles.scenarioCurrentReference, { left: currentPosition }]} />
      </View>
      <Text style={styles.scenarioMarkerLabel}>
        {`${lowPriceLabel}: ${formatCurrency(lowPrice)}   ● ${currentPriceLabel}: ${formatCurrency(currentPrice)}   ● ${testPriceLabel}: ${formatCurrency(price)}   ● ${highPriceLabel}: ${formatCurrency(highPrice)}`}
      </Text>
    </>
  );
};

type GuidedSetupStep =
  | 'business'
  | 'goal'
  | 'periodStart'
  | 'periodEnd'
  | 'sharedCost'
  | 'sharedCostAllocation'
  | 'product'
  | 'quantity'
  | 'unitCost'
  | 'transportCost'
  | 'marketFees'
  | 'minimumPrice'
  | 'complete';

type PeriodPickerTarget = 'startDate' | 'endDate' | 'startTime' | 'endTime';

const GUIDED_SETUP_STEPS: GuidedSetupStep[] = [
  'business',
  'goal',
  'periodStart',
  'periodEnd',
  'sharedCost',
  'sharedCostAllocation',
  'product',
  'quantity',
  'unitCost',
  'transportCost',
  'marketFees',
  'minimumPrice',
];

type Business = {
  BusKntct: string;
  busName: string;
  Nationality?: string;
  [key: `Admin${number}`]: string;
};

type SokoAd = {
  id: string;
  sokokntct: string;
  sokoname: string;
  sokoprice: number;
  itemUnit?: string | null;
  unitQuantity?: number | null;
  itemBrand?: string | null;
  itemCodeBar?: string | null;
  bizName: string;
  businessType?: string | null;
  latitude?: string | null;
  longitude?: string | null;
};

type AnalyticsRecord = {
  id: string;
  ownerSub?: string;
  businessAccount: string;
  recordType: string;
  amountKes: number;
  feesKes?: number | null;
  originalAmount?: number | null;
  currency?: string | null;
  occurredAt: string;
  source: string;
  sourceReference?: string | null;
  itemName?: string | null;
  category?: string | null;
  quantity?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  description?: string | null;
};

type Batch = {
  cloudId?: string;
  localId?: string;
  adId: string;
  createdAt?: string;
  salesStartAt?: string;
  name: string;
  itemCode?: string;
  category?: string;
  quantityAcquired: number;
  stockRecordedAt?: string;
  unitCost: number;
  transportCost: number;
  marketFees: number;
  minimumPrice: number;
  currentPrice: number;
};

type BusinessOrganization = {
  id: string;
  name: string;
  createdByEmail: string;
  branches: Business[];
};

type Session = {
  cloudId?: string;
  businessAccount: string;
  businessName: string;
  periodStart: string;
  periodEnd: string;
  goal: 'profit' | 'waste' | 'cash' | 'balanced';
  organizationId?: string;
  sharedCost: number;
  sharedCostAllocation: 'quantity' | 'revenue' | 'equal';
  batches: Batch[];
  removedBatchAdIds?: string[];
};

type SessionHistoryItem = {
  id: string;
  businessAccount: string;
  businessName: string;
  periodStart: string;
  periodEnd: string;
  goal: string;
  status: string;
  organizationId?: string;
  sharedCost?: number | null;
  sharedCostAllocationMethod?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

const getRecordBatchMatch = (record: AnalyticsRecord, batch: Batch) => {
  const sourceReference = record.sourceReference?.trim() || '';
  const recordTime = new Date(record.occurredAt).getTime();
  const salesStartTime = batch.salesStartAt ? new Date(batch.salesStartAt).getTime() : Number.NaN;
  const isWithinBatchSalesWindow = !batch.salesStartAt
    || (Number.isFinite(recordTime) && Number.isFinite(salesStartTime) && recordTime >= salesStartTime);
  const result = (matches: boolean, matchRule: string) => ({
    matches: matches && isWithinBatchSalesWindow,
    matchRule: !isWithinBatchSalesWindow ? 'outside_batch_sales_window' : matchRule,
  });
  if (record.source === 'NISENTI' && sourceReference.includes(':')) {
    return result(
      sourceReference.startsWith(`${batch.adId}:`),
      sourceReference.startsWith(`${batch.adId}:`) ? 'nisenti_ad_reference' : 'nisenti_ad_reference_mismatch',
    );
  }
  if (record.source === 'INTELLISOKO_MANUAL' && sourceReference.startsWith('intellisoko-')) {
    const belongsToBatch = (batch.cloudId && sourceReference.startsWith(`intellisoko-batch-${batch.cloudId}-`))
      || (batch.localId && sourceReference.startsWith(`intellisoko-batch-${batch.localId}-`))
      || sourceReference.startsWith(`intellisoko-${batch.adId}-`)
      || sourceReference.startsWith(`intellisoko-offline-${batch.adId}-`);
    return result(
      Boolean(belongsToBatch),
      belongsToBatch ? 'intellisoko_batch_reference' : 'intellisoko_batch_reference_mismatch',
    );
  }

  const recordItemName = record.itemName?.trim().toLowerCase();
  if (recordItemName) {
    const itemNameMatches = recordItemName === batch.name.trim().toLowerCase();
    return result(itemNameMatches, itemNameMatches ? 'exact_item_name' : 'item_name_mismatch');
  }
  if (batch.itemCode && record.description?.toLowerCase().includes(batch.itemCode.trim().toLowerCase())) {
    return result(true, 'item_code_in_description');
  }
  const categoryMatches = Boolean(
    batch.category
    && record.category?.trim().toLowerCase() === batch.category.trim().toLowerCase(),
  );
  if (categoryMatches) return result(true, 'exact_category');
  return result(false, 'no_item_match_fields');
};

const isRecordForBatch = (record: AnalyticsRecord, batch: Batch) => (
  getRecordBatchMatch(record, batch).matches
);

const uniqueAnalyticsRecords = (records: AnalyticsRecord[]) => Array.from(
  new Map(records.map(record => [record.sourceReference?.trim() || record.id, record])).values(),
);

const numberValue = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const getCurrencyRate = (nationality: string | null, ratesMap: Record<string, any> | null) => {
  if (!nationality || !ratesMap) return undefined;
  const countryCode = nationalityToCode(nationality)
    || (nationality.trim().length === 2 ? nationality.trim().toUpperCase() : undefined);
  const currencyIso = countryCode ? countryToCurrency[countryCode] : undefined;
  const candidates = [nationality.trim(), countryCode, currencyIso].filter(Boolean).map(value => value!.toUpperCase());
  const rateKey = Object.keys(ratesMap).find(key => candidates.includes(key.trim().toUpperCase()));
  const rate = rateKey ? Number(ratesMap[rateKey]?.sellingPrice) : NaN;
  return Number.isFinite(rate) && rate > 0 ? rate : undefined;
};

const hasValidDisplayCurrencyRate = (nationality: string | null, ratesMap: Record<string, any> | null) => {
  if (!nationality || !ratesMap) return false;
  const countryCode = nationalityToCode(nationality)
    || (nationality.trim().length === 2 ? nationality.trim().toUpperCase() : undefined);
  const currencyIso = countryCode ? countryToCurrency[countryCode] : undefined;
  const candidates = [nationality.trim(), countryCode, currencyIso]
    .filter(Boolean)
    .map(value => value!.toUpperCase());
  const rateKey = Object.keys(ratesMap).find(key => candidates.includes(key.trim().toUpperCase()));
  const rate = rateKey ? Number(ratesMap[rateKey]?.buyingPrice) : NaN;
  return Number.isFinite(rate) && rate > 0;
};

type CurrencyInputProps = {
  value: number;
  nationality: string | null;
  ratesMap: Record<string, any> | null;
  hint: string;
  onCommit: (value: string) => void;
};

function CurrencyInput({ value, nationality, ratesMap, hint, onCommit }: CurrencyInputProps) {
  const rate = getCurrencyRate(nationality, ratesMap);
  const [draft, setDraft] = useState(String(Number((value * (rate || 1)).toFixed(2))));

  useEffect(() => {
    setDraft(String(Number((value * (rate || 1)).toFixed(2))));
  }, [value, rate]);

  return (
    <TextInput
      style={styles.input}
      keyboardType="numeric"
      value={draft}
      onChangeText={setDraft}
      onEndEditing={() => onCommit(draft)}
      placeholder="0"
      placeholderTextColor="#444"
      accessibilityHint={hint}
    />
  );
}

const formatDateInput = (date: Date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-');

const formatPeriodInput = (date: Date) => (
  `${formatDateInput(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
);

const parseDateInput = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day)
    && month >= 1 && month <= 12 && day >= 1 && day <= 31
    && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : new Date();
};

const defaultPeriodInput = (endpoint: 'start' | 'end') => {
  const date = new Date();
  if (endpoint === 'start') {
    date.setHours(0, 0, 0, 0);
  } else {
    date.setDate(date.getDate() + 1);
    date.setHours(23, 59, 0, 0);
  }
  return formatPeriodInput(date);
};

const normalizePeriodInput = (value: unknown, endpoint: 'start' | 'end') => {
  if (typeof value !== 'string') return defaultPeriodInput(endpoint);

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = parseDateInput(value);
    if (formatDateInput(date) === value) {
      return `${value}T${endpoint === 'start' ? '00:00' : '23:59'}`;
    }
    return defaultPeriodInput(endpoint);
  }

  const legacyBoundary = endpoint === 'start'
    ? value.match(/^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.000)?Z$/)
    : value.match(/^(\d{4}-\d{2}-\d{2})T23:59:59(?:\.000)?Z$/);
  if (legacyBoundary) {
    return `${legacyBoundary[1]}T${endpoint === 'start' ? '00:00' : '23:59'}`;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? defaultPeriodInput(endpoint) : formatPeriodInput(parsed);
};

const parsePeriodInput = (value: string, endpoint: 'start' | 'end') => {
  const normalized = normalizePeriodInput(value, endpoint);
  const [dateInput, timeInput] = normalized.split('T');
  const date = parseDateInput(dateInput);
  const [hour, minute] = timeInput.split(':').map(Number);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : endpoint === 'start' ? 0 : 23,
    Number.isInteger(minute) && minute >= 0 && minute <= 59 ? minute : endpoint === 'start' ? 0 : 59,
    endpoint === 'end' ? 59 : 0,
    endpoint === 'end' ? 999 : 0,
  );
};

const formatPeriodDate = (value: string, endpoint: 'start' | 'end') => (
  formatDateInput(parsePeriodInput(value, endpoint))
);

const formatPeriodTime = (value: string, endpoint: 'start' | 'end') => {
  const date = parsePeriodInput(value, endpoint);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

const minutesAgo = (iso: string) => Math.max(0, (Date.now() - new Date(iso).getTime()) / 3600000);

const mapAnalyticsSource = (source: string): string => {
  if (source === 'NISENTI') return 'NISENTI';
  if (source === 'NISENTI_CASH') return 'NISENTI_CASH';
  if (source === 'NISENTI_PARTIAL_PAY') return 'NISENTI_PARTIAL_PAY';
  if (source === 'NISENTI_DELIVERY') return 'NISENTI_DELIVERY';
  if (source === 'CASCADE_SHOPPING') return 'CASCADE_SHOPPING';
  if (source === 'COMB_SETTLEMENT') return 'COMB_SETTLEMENT';
  if (source === 'COMB_AUTO_SETTLEMENT') return 'COMB_AUTO_SETTLEMENT';
  if (source === 'INTELLISOKO_MANUAL') return 'INTELLISOKO_MANUAL';
  if (source === 'MANUAL') return 'MANUAL';
  return 'NISENTI_CHECKOUT';
};

export default function IntelliSokoScreen() {
  const { i18n } = useTranslation();
  const language = i18n.language ? i18n.language.split('-')[0] : 'en';
  const t = intelliSokoTranslations[language] || intelliSokoTranslations.en;
  const tr = (key: string, params: Record<string, string | number> = {}) => {
    const template = t[key] || intelliSokoTranslations.en[key] || key;
    return Object.entries(params).reduce(
      (message, [name, value]) => message.replaceAll(`{${name}}`, String(value)),
      template,
    );
  };
  const [nationality, setNationality] = useState<string | null>(null);
  const [ratesMap, setRatesMap] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPeriod, setSavingPeriod] = useState(false);
  const [savingStockIds, setSavingStockIds] = useState<Set<string>>(new Set());
  const [addingAdIds, setAddingAdIds] = useState<Set<string>>(new Set());
  const [removingBatchIds, setRemovingBatchIds] = useState<Set<string>>(new Set());
  const [closingBatchIds, setClosingBatchIds] = useState<Set<string>>(new Set());
  const [creatingSession, setCreatingSession] = useState(false);
  const [recommendingPrices, setRecommendingPrices] = useState(false);
  const [decidingRecommendation, setDecidingRecommendation] = useState(false);
  const [guidedBusy, setGuidedBusy] = useState(false);
  const [guidedBusyAdId, setGuidedBusyAdId] = useState('');
  const saleSaveInFlight = useRef(false);
  const batchActionInFlight = useRef(new Set<string>());
  const guidedActionInFlight = useRef(false);
  const recommendationActionInFlight = useRef(false);
  const [ownerSub, setOwnerSub] = useState('');
  const [signedInEmail, setSignedInEmail] = useState('');
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selectedBusiness, setSelectedBusiness] = useState<Business | null>(null);
  const [organizations, setOrganizations] = useState<BusinessOrganization[]>([]);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState('');
  const [sharedCost, setSharedCost] = useState('0');
  const [sharedCostAllocation, setSharedCostAllocation] = useState<Session['sharedCostAllocation']>('equal');
  const [ads, setAds] = useState<SokoAd[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsRecord[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [sessionHistory, setSessionHistory] = useState<SessionHistoryItem[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [deletingSessionId, setDeletingSessionId] = useState('');
  const [sessionReloadKey, setSessionReloadKey] = useState(0);
  const [periodStart, setPeriodStart] = useState(defaultPeriodInput('start'));
  const [periodEnd, setPeriodEnd] = useState(defaultPeriodInput('end'));
  const [datePickerTarget, setDatePickerTarget] = useState<PeriodPickerTarget | null>(null);
  const [goal, setGoal] = useState<Session['goal']>('balanced');
  const [manualAdId, setManualAdId] = useState('');
  const [manualQuantity, setManualQuantity] = useState('1');
  const [manualPrice, setManualPrice] = useState('');
  const [manualSaleFormOpen, setManualSaleFormOpen] = useState(false);
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [scenarioPrices, setScenarioPrices] = useState<Record<string, number>>({});
  const scenarioResetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scenarioProjectionLogAt = useRef(0);
  const [latestRecommendation, setLatestRecommendation] = useState<any>(null);
  const [guidedStep, setGuidedStep] = useState<GuidedSetupStep | null>(null);
  const [guidedBatchId, setGuidedBatchId] = useState('');
  const [guidedInput, setGuidedInput] = useState('');
  const [guidedError, setGuidedError] = useState(false);
  const pendingAdAdds = useRef(new Set<string>());
  const stockSaveInFlight = useRef(new Set<string>());
  const sessionActionInFlight = useRef(false);

  const storageKey = useMemo(() => selectedBusiness
    ? `intelliSoko:session:${selectedBusiness.BusKntct}`
    : 'intelliSoko:session', [selectedBusiness]);

  const countryCode = nationality ? nationalityToCode(nationality) : undefined;
  const currencyCode = countryCode ? countryToCurrency[countryCode] : undefined;
  const conversionRate = getCurrencyRate(nationality, ratesMap);
  const inputCurrency = nationality && conversionRate ? currencyCode || 'CHF' : 'CHF';
  const formatCurrency = (amount: number) => formatAmountSync(amount, nationality || undefined, ratesMap);
  const handlePeriodPickerChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (datePickerTarget && selectedDate) {
      const endpoint = datePickerTarget.startsWith('start') ? 'start' : 'end';
      const currentValue = endpoint === 'start' ? periodStart : periodEnd;
      const currentDate = parsePeriodInput(currentValue, endpoint);
      if (datePickerTarget.endsWith('Date')) {
        currentDate.setFullYear(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
      } else {
        currentDate.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
      }
      const updatedValue = formatPeriodInput(currentDate);
      if (endpoint === 'start') setPeriodStart(updatedValue);
      else setPeriodEnd(updatedValue);
    }

    if (event.type === 'dismissed' || Platform.OS === 'android') {
      setDatePickerTarget(null);
    }
  };
  const renderPeriodPicker = () => {
    if (!datePickerTarget) return null;
    const endpoint = datePickerTarget.startsWith('start') ? 'start' : 'end';
    const value = endpoint === 'start' ? periodStart : periodEnd;
    return (
      <>
        <DateTimePicker
          value={parsePeriodInput(value, endpoint)}
          mode={datePickerTarget.endsWith('Date') ? 'date' : 'time'}
          display="spinner"
          onChange={handlePeriodPickerChange}
        />
        {Platform.OS === 'ios' && (
          <TouchableOpacity
            accessibilityRole="button"
            style={[styles.button, { backgroundColor: '#1678b9' }]}
            onPress={() => setDatePickerTarget(null)}
          >
            <Text style={styles.buttonText}>{tr('close')}</Text>
          </TouchableOpacity>
        )}
      </>
    );
  };
  const convertAmountToBase = (amount: number) => (
    amount === 0 || !nationality ? Promise.resolve(amount) : convertForeignToChf(amount, nationality)
  );
  const showCurrencyConversionError = (error: unknown) => {
    console.error('Failed to convert intelliSoko amount to the base currency:', error);
    Alert.alert(tr('title'), tr('currencyConversionFailed'));
  };
  const getSessionFeeQuote = async () => {
    const result: any = await client.graphql({
      query: INTELLISOKO_FEE_COMPANY_QUERY,
      variables: { AdminId: '' },
    });
    const company = result?.data?.getCompany;
    const fee = company?.intelliSokoFee;
    if (
      !company?.AdminId
      || typeof fee !== 'number'
      || !Number.isFinite(fee)
      || fee < 0
    ) {
      throw new Error('SESSION_FEE_SETTINGS_UNAVAILABLE');
    }
    return { configuredFee: fee, amountChf: fee };
  };
  const getScenarioFeeQuote = async () => {
    const sessionFeeQuote = await getSessionFeeQuote();
    return {
      ...sessionFeeQuote,
      amountChf: calculateIntelliSokoScenarioFee(sessionFeeQuote.configuredFee),
    };
  };
  const requestSessionFeeConfirmation = (message: string, title = tr('scenarioFeeTitle')) => new Promise<boolean>(resolve => {
    Alert.alert(
      title,
      message,
      [
        { text: tr('cancel'), style: 'cancel', onPress: () => resolve(false) },
        { text: tr('guideContinue'), onPress: () => resolve(true) },
      ],
      { cancelable: false },
    );
  });
  const chargeSessionFee = async (quote: Awaited<ReturnType<typeof getSessionFeeQuote>>, confirmationTitle = tr('scenarioFeeTitle')) => {
    if (quote.amountChf === 0) return true;
    const biznaResult: any = await client.graphql({
      query: INTELLISOKO_FEE_BIZNA_QUERY,
      variables: { BusKntct: selectedBusiness?.BusKntct },
    });
    const bizna = biznaResult?.data?.getBizna;
    const businessBalance = Number(bizna?.earningsBal);
    const businessNetEarnings = Number(bizna?.netEarnings);
    if (
      !bizna?.BusKntct
      || !Number.isFinite(businessBalance)
      || !Number.isFinite(businessNetEarnings)
    ) {
      throw new Error('SESSION_FEE_ACCOUNT_UNAVAILABLE');
    }

    let payer: 'business' | 'personal' = 'business';
    let personalAccount: any = null;
    let personalBalance = 0;
    if (businessBalance < quote.amountChf) {
      if (!signedInEmail) throw new Error('SESSION_FEE_ACCOUNT_UNAVAILABLE');
      const personalResult: any = await client.graphql({
        query: INTELLISOKO_FEE_PERSONAL_QUERY,
        variables: { awsemail: signedInEmail },
      });
      personalAccount = personalResult?.data?.getSMAccount;
      personalBalance = Number(personalAccount?.balance);
      if (!personalAccount?.awsemail || !Number.isFinite(personalBalance) || personalBalance < quote.amountChf) {
        throw new Error('SESSION_FEE_INSUFFICIENT');
      }
      const amountDisplay = formatCurrency(quote.amountChf);
      const fallbackConfirmed = await requestSessionFeeConfirmation(
        tr('scenarioPersonalFeeConfirmation', { amount: amountDisplay }),
        confirmationTitle,
      );
      if (!fallbackConfirmed) return false;
      payer = 'personal';
    }

    const companyResult: any = await client.graphql({
      query: INTELLISOKO_FEE_COMPANY_QUERY,
      variables: { AdminId: '' },
    });
    const company = companyResult?.data?.getCompany;
    if (
      !company?.AdminId
      || company.intelliSokoFee !== quote.configuredFee
    ) {
      throw new Error('SESSION_FEE_CHANGED');
    }
    const companyEarningBal = Number(company.companyEarningBal);
    const companyEarning = Number(company.companyEarning);
    if (!Number.isFinite(companyEarningBal) || !Number.isFinite(companyEarning)) {
      throw new Error('SESSION_FEE_ACCOUNT_UNAVAILABLE');
    }

    let debitedBusinessBalance: number | null = null;
    let debitedBusinessNetEarnings: number | null = null;
    let debitedPersonalBalance: number | null = null;
    if (payer === 'business') {
      debitedBusinessBalance = businessBalance - quote.amountChf;
      debitedBusinessNetEarnings = businessNetEarnings - quote.amountChf;
      const debitResult: any = await client.graphql({
        query: INTELLISOKO_FEE_UPDATE_BIZNA,
        variables: {
          input: {
            BusKntct: bizna.BusKntct,
            earningsBal: debitedBusinessBalance,
            netEarnings: debitedBusinessNetEarnings,
          },
          condition: {
            earningsBal: { eq: businessBalance },
            netEarnings: { eq: businessNetEarnings },
          },
        },
      });
      if (!debitResult?.data?.updateBizna?.BusKntct) {
        throw new Error('SESSION_FEE_DEBIT_FAILED');
      }
    } else {
      debitedPersonalBalance = personalBalance - quote.amountChf;
      const debitResult: any = await client.graphql({
        query: INTELLISOKO_FEE_UPDATE_PERSONAL,
        variables: {
          input: { awsemail: personalAccount.awsemail, balance: debitedPersonalBalance },
          condition: { balance: { eq: personalBalance } },
        },
      });
      if (!debitResult?.data?.updateSMAccount?.awsemail) {
        throw new Error('SESSION_FEE_DEBIT_FAILED');
      }
    }

    try {
      const creditResult: any = await client.graphql({
        query: INTELLISOKO_FEE_UPDATE_COMPANY,
        variables: {
          input: {
            AdminId: company.AdminId,
            companyEarningBal: companyEarningBal + quote.amountChf,
            companyEarning: companyEarning + quote.amountChf,
          },
          condition: {
            companyEarningBal: { eq: companyEarningBal },
            companyEarning: { eq: companyEarning },
          },
        },
      });
      if (!creditResult?.data?.updateCompany?.AdminId) {
        throw new Error('SESSION_FEE_CREDIT_FAILED');
      }
    } catch (error) {
      try {
        if (payer === 'business' && debitedBusinessBalance !== null && debitedBusinessNetEarnings !== null) {
          const refundResult: any = await client.graphql({
            query: INTELLISOKO_FEE_UPDATE_BIZNA,
            variables: {
              input: {
                BusKntct: bizna.BusKntct,
                earningsBal: businessBalance,
                netEarnings: businessNetEarnings,
              },
              condition: {
                earningsBal: { eq: debitedBusinessBalance },
                netEarnings: { eq: debitedBusinessNetEarnings },
              },
            },
          });
          if (!refundResult?.data?.updateBizna?.BusKntct) {
            throw new Error('SESSION_FEE_REFUND_FAILED');
          }
        } else if (debitedPersonalBalance !== null) {
          const refundResult: any = await client.graphql({
            query: INTELLISOKO_FEE_UPDATE_PERSONAL,
            variables: {
              input: { awsemail: personalAccount.awsemail, balance: personalBalance },
              condition: { balance: { eq: debitedPersonalBalance } },
            },
          });
          if (!refundResult?.data?.updateSMAccount?.awsemail) {
            throw new Error('SESSION_FEE_REFUND_FAILED');
          }
        }
      } catch (refundError) {
        console.error('intelliSoko fee credit failed and payer refund was not confirmed:', { error, refundError });
        throw new Error('SESSION_FEE_REFUND_FAILED');
      }
      console.error('intelliSoko fee credit failed; payer debit was reversed:', error);
      throw new Error('SESSION_FEE_CREDIT_FAILED');
    }
    return true;
  };

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      if (!state.isConnected || !ownerSub) return;
      void (async () => {
        try {
          const result: any = await client.graphql({
            query: listIntelliSokoOfflineQueues,
            variables: {
              filter: { ownerSub: { eq: ownerSub }, status: { eq: 'QUEUED' } },
              limit: 500,
            },
          });
          for (const queued of result?.data?.listIntelliSokoOfflineQueues?.items || []) {
            const payload = typeof queued.payload === 'string' ? JSON.parse(queued.payload) : queued.payload;
            if (!payload || payload.batchId === undefined) continue;
            const quantity = Number(payload.quantity) || 0;
            const price = Number(payload.price) || 0;
            if (quantity <= 0 || price <= 0) continue;
            const queuedBasePrice = Number(payload.basePrice);
            const priceBase = Number.isFinite(queuedBasePrice) && queuedBasePrice > 0
              ? queuedBasePrice
              : payload.nationality
                ? await convertForeignToChf(price, payload.nationality)
                : price;
            await saveBusinessPerformanceEntry({
              ownerSub,
              businessAccount: queued.businessAccount,
              recordType: 'REVENUE',
              amountKes: priceBase * quantity,
              originalAmount: price * quantity,
              currency: payload.currencyCode || 'CHF',
              exchangeRateToKes: priceBase / price,
              occurredAt: payload.occurredAt || new Date().toISOString(),
              source: 'INTELLISOKO_MANUAL',
              sourceReference: queued.idempotencyKey,
              itemName: payload.itemName,
              quantity,
              fulfillmentType: 'PICKUP',
            });
            await client.graphql({
              query: createIntelliSokoSaleEvent,
              variables: {
                input: {
                  ownerSub,
                  sessionId: payload.sessionId,
                  batchId: payload.batchId,
                  adId: payload.adId,
                  businessAccount: queued.businessAccount,
                  itemName: payload.itemName,
                  quantity,
                  unitPrice: priceBase,
                  grossAmount: priceBase * quantity,
                  netAmount: priceBase * quantity,
                  currency: 'CHF',
                  source: 'INTELLISOKO_MANUAL',
                  sourceReference: queued.idempotencyKey,
                  paymentStatus: 'RECORDED',
                  occurredAt: payload.occurredAt || new Date().toISOString(),
                  recordedAt: new Date().toISOString(),
                  matchingStatus: 'EXACT',
                  matchingConfidence: 1,
                  reconciliationStatus: 'CONFIRMED',
                  idempotencyKey: queued.idempotencyKey,
                },
              },
            });
            await client.graphql({ query: deleteIntelliSokoOfflineQueue, variables: { input: { id: queued.id } } });
          }
        } catch (error) {
          console.error('Failed to replay intelliSoko offline queue:', error);
        }
      })();
    });
    return unsubscribe;
  }, [ownerSub]);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const user = await getCurrentUser();
        const attributes = await fetchUserAttributes();
        const email = String(attributes.email || '').trim();
        setOwnerSub(user.userId);
        setSignedInEmail(email);

        try {
          const [accountResult, exchangeResult]: any[] = await Promise.all([
            client.graphql({ query: getSMAccount, variables: { awsemail: email } }),
            client.graphql({ query: listExRates, variables: { limit: 500 } }),
          ]);
          setNationality(accountResult?.data?.getSMAccount?.nationality || null);
          const rateItems = exchangeResult?.data?.listExRates?.items;
          const loadedRates: Record<string, any> = {};
          if (Array.isArray(rateItems)) {
            rateItems.forEach((rate: any) => {
              if (rate && typeof rate.cur === 'string') loadedRates[rate.cur] = rate;
            });
          }
          setRatesMap(loadedRates);
        } catch (currencyLoadError) {
          console.warn('intelliSoko could not load currency preferences; using base currency:', currencyLoadError);
          setNationality(null);
          setRatesMap(null);
        }

        let allBusinesses: Business[] = [];
        let nextToken: string | null = null;
        do {
          const result: any = await client.graphql({
            query: listBiznas,
            variables: { limit: 500, nextToken },
          });
          const page = result?.data?.listBiznas;
          allBusinesses = allBusinesses.concat((page?.items || []).filter((item: Business | null) => item?.BusKntct));
          nextToken = page?.nextToken || null;
        } while (nextToken);

        const normalizedEmail = email.toLowerCase();
        const administered = allBusinesses.filter((business: Business) =>
          Array.from({ length: 50 }, (_, index) => business[`Admin${index + 1}`])
            .some(adminEmail => typeof adminEmail === 'string' && adminEmail.trim().toLowerCase() === normalizedEmail)
        );

        let created: Business[] = [];
        let createdToken: string | null = null;
        do {
          const result: any = await client.graphql({
            query: biznasByCreatorEmail,
            variables: { email, limit: 500, nextToken: createdToken },
          });
          created = created.concat(result?.data?.biznasByCreatorEmail?.items || []);
          createdToken = result?.data?.biznasByCreatorEmail?.nextToken || null;
        } while (createdToken);

        const byAccount = new Map<string, Business>();
        [...administered, ...created].forEach(business => {
          if (business?.BusKntct) byAccount.set(business.BusKntct, business);
        });
        const visible = Array.from(byAccount.values());
        setBusinesses(visible);

        const organizationRows: any[] = [];
        let organizationToken: string | null = null;
        do {
          const organizationResult: any = await client.graphql({
            query: businessOrganizationsByCreator,
            variables: { createdByEmail: email, limit: 500, nextToken: organizationToken },
          });
          const organizationPage = organizationResult?.data?.businessOrganizationsByCreator;
          organizationRows.push(...(organizationPage?.items || []).filter(Boolean));
          organizationToken = organizationPage?.nextToken || null;
        } while (organizationToken);

        const visibleOrganizationIds = new Set<string>(organizationRows.map((organization: any) => organization.id));
        allBusinesses.forEach((business: Business & { organizationId?: string }) => {
          if (business.organizationId) visibleOrganizationIds.add(business.organizationId);
        });

        const organizationDetails = await Promise.all(Array.from(visibleOrganizationIds).map(async id => {
          const owned = organizationRows.find((organization: any) => organization.id === id);
          if (owned) return owned;
          const result: any = await client.graphql({ query: getBusinessOrganization, variables: { id } });
          return result?.data?.getBusinessOrganization;
        }));

        const loadedOrganizations = organizationDetails
          .filter(Boolean)
          .map((organization: any) => ({
            ...organization,
            branches: allBusinesses.filter((business: Business & { organizationId?: string }) => business.organizationId === organization.id),
          }));
        setOrganizations(loadedOrganizations);
        setSelectedBusiness(visible[0] || null);
      } catch (error) {
        console.error('Failed to load intelliSoko accounts:', error);
        Alert.alert(tr('title'), tr('loadAccountsFailed'));
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  useEffect(() => {
    if (!selectedBusiness) return;
    const loadBusiness = async () => {
      let loadStage = 'loading ads';
      try {
        setLoading(true);
        setSessionHistory([]);
        setSession(null);
        setLatestRecommendation(null);
        let adToken: string | null = null;
        let loadedAds: SokoAd[] = [];
        do {
          const result: any = await client.graphql({
            query: listSokoAds,
            variables: {
              filter: { sokokntct: { eq: selectedBusiness.BusKntct } },
              limit: 500,
              nextToken: adToken,
            },
          });
          const page = result?.data?.listSokoAds;
          loadedAds = loadedAds.concat((page?.items || []).filter(Boolean));
          adToken = page?.nextToken || null;
        } while (adToken);
        setAds(Array.from(new Map(loadedAds.map(ad => [ad.id, ad])).values()));

        loadStage = 'loading NiSenti sales';
        let recordToken: string | null = null;
        let loadedRecords: AnalyticsRecord[] = [];
        do {
          const result: any = await client.graphql({
            query: listBusinessPerformanceRecords,
            variables: {
              filter: { businessAccount: { eq: selectedBusiness.BusKntct } },
              limit: 500,
              nextToken: recordToken,
            },
          });
          const page = result?.data?.listBusinessPerformanceRecords;
          loadedRecords = loadedRecords.concat((page?.items || []).filter(Boolean));
          recordToken = page?.nextToken || null;
        } while (recordToken);
        setAnalytics(previous => uniqueAnalyticsRecords([
          ...loadedRecords,
          ...previous.filter(record => record.businessAccount === selectedBusiness.BusKntct),
        ]));

        loadStage = 'loading intelliSoko session history';
        let restored: Session | null = null;
        let sessionToken: string | null = null;
        const history: SessionHistoryItem[] = [];
        do {
          const sessionResult: any = await client.graphql({
            query: listIntelliSokoSessions,
            variables: {
              filter: { businessAccount: { eq: selectedBusiness.BusKntct } },
              limit: 500,
              nextToken: sessionToken,
            },
          });
          const page = sessionResult?.data?.listIntelliSokoSessions;
          history.push(...(page?.items || []).filter(Boolean));
          sessionToken = page?.nextToken || null;
        } while (sessionToken);
        history.sort((left, right) =>
          String(right.updatedAt || right.createdAt || '').localeCompare(String(left.updatedAt || left.createdAt || '')),
        );
        setSessionHistory(history);
        const selectedCloudSession = history.find(item => item.id === selectedSessionId);
        const activeCloudSession = history.find(item => item.status === 'ACTIVE');
        const cloudSession = selectedCloudSession || activeCloudSession || history[0];
        if ((cloudSession?.id || '') !== selectedSessionId) setSelectedSessionId(cloudSession?.id || '');

        if (cloudSession?.id) {
          loadStage = 'loading session recommendations';
          const recommendationResult: any = await client.graphql({
            query: listIntelliSokoRecommendations,
            variables: { filter: { sessionId: { eq: cloudSession.id } }, limit: 20 },
          });
          const recommendations = recommendationResult?.data?.listIntelliSokoRecommendations?.items || [];
          setLatestRecommendation(recommendations
            .filter((recommendation: any) => recommendation?.decision === 'PENDING')
            .sort((left: any, right: any) => String(right.createdAt).localeCompare(String(left.createdAt)))[0] || null);
          loadStage = 'loading session batches';
          const batchResult: any = await client.graphql({
            query: listIntelliSokoBatches,
            variables: {
              filter: {
                sessionId: { eq: cloudSession.id },
              },
              limit: 500,
            },
          });
          const listedBatches = (batchResult?.data?.listIntelliSokoBatches?.items || [])
            .filter((batch: any) => batch && typeof batch.adId === 'string' && batch.adId.length > 0);
          const currentBatchesByAdId = new Map<string, any>();
          listedBatches
            .filter((batch: any) => batch.status !== 'CANCELLED')
            .sort((left: any, right: any) => String(left.createdAt || '').localeCompare(String(right.createdAt || '')))
            .forEach((batch: any) => currentBatchesByAdId.set(batch.adId, batch));
          const currentBatches = Array.from(currentBatchesByAdId.values());
          const currentBatchIds = new Set(currentBatches.map((batch: any) => batch.id));
          const removedBatchAdIds: string[] = Array.from(new Set<string>(
            listedBatches
              .filter((batch: any) => batch.status === 'CANCELLED' || !currentBatchIds.has(batch.id))
              .map((batch: any): string => batch.adId),
          ));
          restored = {
            cloudId: cloudSession.id,
            businessAccount: cloudSession.businessAccount,
            businessName: cloudSession.businessName,
            periodStart: normalizePeriodInput(cloudSession.periodStart, 'start'),
            periodEnd: normalizePeriodInput(cloudSession.periodEnd, 'end'),
            goal: ['PROFIT', 'WASTE', 'CASH', 'BALANCED'].includes(String(cloudSession.goal).toUpperCase())
              ? String(cloudSession.goal).toLowerCase() as Session['goal']
              : 'balanced',
            organizationId: cloudSession.organizationId || undefined,
            sharedCost: Number(cloudSession.sharedCost) || 0,
            sharedCostAllocation: (cloudSession.sharedCostAllocationMethod || 'equal') as Session['sharedCostAllocation'],
            removedBatchAdIds,
            batches: currentBatches.map((batch: any) => {
              const hasEarlierBatch = listedBatches.some((earlierBatch: any) =>
                earlierBatch.id !== batch.id
                && earlierBatch.adId === batch.adId
                && earlierBatch.createdAt
                && batch.createdAt
                && new Date(earlierBatch.createdAt).getTime() <= new Date(batch.createdAt).getTime()
              );
              return {
                cloudId: batch.id,
                createdAt: batch.createdAt || undefined,
                salesStartAt: hasEarlierBatch ? batch.createdAt : undefined,
                adId: batch.adId,
                name: String(batch.name || 'Item'),
                itemCode: batch.itemCode || undefined,
                category: batch.category || undefined,
                quantityAcquired: Number(batch.quantityAcquired) || 0,
                stockRecordedAt: batch.stockRecordedAt || undefined,
                unitCost: Number(batch.unitCost) || 0,
                transportCost: Number(batch.transportCost) || 0,
                marketFees: Number(batch.marketFees) || 0,
                minimumPrice: Number(batch.minimumPrice) || 0,
                currentPrice: Number(batch.currentPrice) || 0,
              };
            }),
          };
        } else {
          const raw = await AsyncStorage.getItem(`intelliSoko:session:${selectedBusiness.BusKntct}`);
          if (raw) {
            const cached: unknown = JSON.parse(raw);
            if (cached && typeof cached === 'object' && !Array.isArray(cached)) {
              const cachedSession = cached as Partial<Session>;
              restored = {
                ...cachedSession,
                businessAccount: selectedBusiness.BusKntct,
                businessName: String(cachedSession.businessName || selectedBusiness.busName),
                periodStart: normalizePeriodInput(cachedSession.periodStart, 'start'),
                periodEnd: normalizePeriodInput(cachedSession.periodEnd, 'end'),
                goal: ['profit', 'waste', 'cash', 'balanced'].includes(String(cachedSession.goal))
                  ? cachedSession.goal as Session['goal']
                  : 'balanced',
                sharedCost: Number(cachedSession.sharedCost) || 0,
                sharedCostAllocation: ['quantity', 'revenue', 'equal'].includes(String(cachedSession.sharedCostAllocation))
                  ? cachedSession.sharedCostAllocation as Session['sharedCostAllocation']
                  : 'equal',
                removedBatchAdIds: Array.isArray(cachedSession.removedBatchAdIds)
                  ? cachedSession.removedBatchAdIds.filter((adId): adId is string => typeof adId === 'string')
                  : [],
                batches: Array.isArray(cachedSession.batches)
                  ? cachedSession.batches.filter(batch => batch && typeof batch.adId === 'string').map(batch => ({
                    ...batch,
                    localId: batch.localId || String(uuid.v4()),
                    name: String(batch.name || 'Item'),
                  }))
                  : [],
              } as Session;
            }
          }
        }

        if (restored) {
          loadStage = 'reconciling historical NiSenti sales';
          restored.batches = Array.isArray(restored.batches)
            ? Array.from(new Map(
              restored.batches
                .filter(batch => batch && typeof batch.adId === 'string')
                .map(batch => [batch.adId, batch]),
            ).values())
            : [];
          if (restored.cloudId && ownerSub) {
            loadStage = 'loading existing sale event references';
            let eventToken: string | null = null;
            const existingKeys = new Set<string>();
            do {
              const eventResult: any = await client.graphql({
                query: listIntelliSokoSaleEvents,
                variables: {
                  filter: { businessAccount: { eq: selectedBusiness.BusKntct } },
                  limit: 500,
                  nextToken: eventToken,
                },
              });
              const eventPage = eventResult?.data?.listIntelliSokoSaleEvents;
              for (const event of eventPage?.items || []) {
                if (event?.sourceReference) existingKeys.add(event.sourceReference);
                if (event?.idempotencyKey) existingKeys.add(event.idempotencyKey);
              }
              eventToken = eventPage?.nextToken || null;
            } while (eventToken);

            const periodStartTime = parsePeriodInput(restored.periodStart, 'start').getTime();
            const periodEndTime = parsePeriodInput(restored.periodEnd, 'end').getTime();

            loadStage = 'reconciling historical NiSenti sales';
            for (const batch of restored.batches) {
              if (!batch.cloudId) continue;
              const matchingRecords = uniqueAnalyticsRecords(loadedRecords.filter(record =>
                record.recordType === 'REVENUE'
                && isRecordForBatch(record, batch)
                && new Date(record.occurredAt).getTime() >= periodStartTime
                && new Date(record.occurredAt).getTime() <= periodEndTime
              ));

              let quantitySold = 0;
              for (const record of matchingRecords) {
                const quantity = Number(record.quantity) || 0;
                quantitySold += quantity;
                const key = record.sourceReference?.trim() || `analytics:${record.id}`;
                if (existingKeys.has(key)) continue;

                const occurredAt = new Date(record.occurredAt).toISOString();
                const amountKes = Number(record.amountKes) || 0;
                await client.graphql({
                  query: createIntelliSokoSaleEvent,
                  variables: {
                    input: {
                      ownerSub,
                      sessionId: restored.cloudId,
                      batchId: batch.cloudId,
                      adId: batch.adId,
                      businessAccount: selectedBusiness.BusKntct,
                      itemName: batch.name,
                      quantity,
                      unitPrice: quantity > 0 ? amountKes / quantity : amountKes,
                      grossAmount: amountKes,
                      feesAndDiscounts: 0,
                      netAmount: amountKes,
                      currency: 'KES',
                      source: mapAnalyticsSource(record.source),
                      sourceReference: key,
                      paymentMethod: record.source,
                      paymentStatus: 'RECORDED',
                      occurredAt,
                      recordedAt: occurredAt,
                      latitude: record.latitude || undefined,
                      longitude: record.longitude || undefined,
                      matchingStatus: 'EXACT',
                      matchingConfidence: 1,
                      reconciliationStatus: 'CONFIRMED',
                      idempotencyKey: key,
                    },
                  },
                });
                existingKeys.add(key);
              }

              const quantityRemaining = Math.max(0, batch.quantityAcquired - quantitySold);
              await client.graphql({
                query: updateIntelliSokoBatch,
                variables: {
                  input: {
                    id: batch.cloudId,
                    quantitySold,
                    quantityRemaining,
                  },
                },
              });
            }
          }

          setSession(restored);
          setPeriodStart(restored.periodStart);
          setPeriodEnd(restored.periodEnd);
          setGoal(restored.goal);
          setSharedCost(String(restored.sharedCost));
          setSharedCostAllocation(restored.sharedCostAllocation);
          setSelectedOrganizationId(restored.organizationId || '');
        } else {
          setSession(null);
          setLatestRecommendation(null);
        }
      } catch (error) {
        console.error(`Failed to load intelliSoko business data while ${loadStage}:`, error);
        Alert.alert(tr('title'), tr('loadBusinessDataFailed'));
      } finally {
        setLoading(false);
      }
    };
    void loadBusiness();
  }, [selectedBusiness, sessionReloadKey]);

  useEffect(() => {
    const businessAccount = selectedBusiness?.BusKntct;
    if (!businessAccount) return;

    const subscriptionVariables = {
      filter: { businessAccount: { eq: businessAccount } },
    };
    const upsertRecord = (record: AnalyticsRecord | null | undefined) => {
      if (
        !record?.id
        || record.businessAccount !== businessAccount
      ) return;
      if (record.recordType !== 'REVENUE') {
        setAnalytics(previous => previous.filter(existing => existing.id !== record.id));
        return;
      }
      setAnalytics(previous => uniqueAnalyticsRecords([
        ...previous.filter(existing => existing.id !== record.id),
        record,
      ]));
    };
    const removeRecord = (record: AnalyticsRecord | null | undefined) => {
      if (
        !record?.id
        || record.businessAccount !== businessAccount
      ) return;
      setAnalytics(previous => previous.filter(existing => existing.id !== record.id));
    };

    const subscriptions = [
      (client.graphql({
        query: onCreateBusinessPerformanceRecord,
        variables: subscriptionVariables,
      }) as unknown as Observable<any>).subscribe({
        next: (result: any) => upsertRecord(result?.data?.onCreateBusinessPerformanceRecord),
        error: error => console.error('IntelliSoko sales-create subscription failed:', error),
      }),
      (client.graphql({
        query: onUpdateBusinessPerformanceRecord,
        variables: subscriptionVariables,
      }) as unknown as Observable<any>).subscribe({
        next: (result: any) => upsertRecord(result?.data?.onUpdateBusinessPerformanceRecord),
        error: error => console.error('IntelliSoko sales-update subscription failed:', error),
      }),
      (client.graphql({
        query: onDeleteBusinessPerformanceRecord,
        variables: subscriptionVariables,
      }) as unknown as Observable<any>).subscribe({
        next: (result: any) => removeRecord(result?.data?.onDeleteBusinessPerformanceRecord),
        error: error => console.error('IntelliSoko sales-delete subscription failed:', error),
      }),
    ];

    return () => subscriptions.forEach(subscription => subscription.unsubscribe());
  }, [selectedBusiness?.BusKntct]);

  const saveSession = async (input: Session): Promise<boolean> => {
    const next = {
      ...input,
      batches: Array.from(new Map(input.batches.map(batch => [batch.adId, batch])).values()),
    };
    setSession(next);
    await AsyncStorage.setItem(`intelliSoko:session:${next.businessAccount}`, JSON.stringify(next));

    if (!ownerSub) return true;
    try {
      await client.graphql({
        query: createIntelliSokoSellerMemory,
        variables: {
          input: {
            ownerSub,
            businessId: next.businessAccount,
            memoryType: 'SELLING_GOAL',
            subjectType: 'BUSINESS',
            subjectId: next.businessAccount,
            key: 'preferredGoal',
            value: JSON.stringify({ goal: next.goal }),
            confidenceScore: 1,
            sourceType: 'SELLER_CONFIRMATION',
            sourceId: next.cloudId,
            confirmedBySeller: true,
          },
        },
      });
      let cloudSessionId = next.cloudId;
      if (cloudSessionId) {
        await client.graphql({
          query: updateIntelliSokoSession,
          variables: {
            input: {
              id: cloudSessionId,
              periodStart: parsePeriodInput(next.periodStart, 'start').toISOString(),
              periodEnd: parsePeriodInput(next.periodEnd, 'end').toISOString(),
              goal: next.goal.toUpperCase(),
              status: 'ACTIVE',
              businessName: next.businessName,
              organizationId: next.organizationId,
              sharedCostAllocationMethod: next.sharedCostAllocation,
              sharedCost: next.sharedCost,
            },
          },
        });
      } else {
        const result: any = await client.graphql({
          query: createIntelliSokoSession,
          variables: {
            input: {
              ownerSub,
              businessAccount: next.businessAccount,
              businessName: next.businessName,
              periodStart: parsePeriodInput(next.periodStart, 'start').toISOString(),
              periodEnd: parsePeriodInput(next.periodEnd, 'end').toISOString(),
              goal: next.goal.toUpperCase(),
              status: 'ACTIVE',
              organizationId: next.organizationId,
              sharedCostAllocationMethod: next.sharedCostAllocation,
              sharedCost: next.sharedCost,
            },
          },
        });
        cloudSessionId = result?.data?.createIntelliSokoSession?.id;
        if (cloudSessionId) setSession({ ...next, cloudId: cloudSessionId });
      }

      if (!cloudSessionId) return false;
      const persistedSession = { ...next, cloudId: cloudSessionId };
      for (const batch of next.batches) {
        const batchInput = {
          sessionId: cloudSessionId,
          adId: batch.adId,
          ownerSub,
          businessAccount: next.businessAccount,
          name: batch.name,
          category: batch.category,
          itemCode: batch.itemCode,
          quantityAcquired: batch.quantityAcquired,
          stockRecordedAt: batch.stockRecordedAt,
          unitCost: batch.unitCost,
          transportCost: batch.transportCost,
          marketFees: batch.marketFees,
          minimumPrice: batch.minimumPrice,
          currentPrice: batch.currentPrice,
          status: 'ACTIVE',
        };
        if (batch.cloudId) {
          await client.graphql({
            query: updateIntelliSokoBatch,
            variables: { input: { id: batch.cloudId, ...batchInput } },
          });
        } else {
          const result: any = await client.graphql({
            query: createIntelliSokoBatch,
            variables: { input: batchInput },
          });
          const cloudBatchId = result?.data?.createIntelliSokoBatch?.id;
          if (cloudBatchId) {
            batch.cloudId = cloudBatchId;
          }
        }
      }
      setSession(persistedSession);
      setSelectedSessionId(cloudSessionId);
      setSessionHistory(previous => {
        const existing = previous.find(item => item.id === cloudSessionId);
        return [{
          ...existing,
          id: cloudSessionId!,
          businessAccount: next.businessAccount,
          businessName: next.businessName,
          periodStart: parsePeriodInput(next.periodStart, 'start').toISOString(),
          periodEnd: parsePeriodInput(next.periodEnd, 'end').toISOString(),
          goal: next.goal.toUpperCase(),
          status: 'ACTIVE',
          createdAt: existing?.createdAt,
          updatedAt: new Date().toISOString(),
        }, ...previous.filter(item => item.id !== cloudSessionId)];
      });
      return true;
    } catch (error) {
      console.error('Failed to persist intelliSoko session:', error);
      return false;
    }
  };

  const startNewSession = () => {
    if (!selectedBusiness) return;

    const createSession = async () => {
      if (sessionActionInFlight.current) return;
      sessionActionInFlight.current = true;
      setCreatingSession(true);
      try {
        const start = parsePeriodInput(periodStart, 'start');
        const end = parsePeriodInput(periodEnd, 'end');
        if (end.getTime() < start.getTime()) {
          Alert.alert(tr('title'), tr('guideInvalidPeriod'));
          return;
        }
        if (!ownerSub) throw new Error('SESSION_FEE_ACCOUNT_UNAVAILABLE');

        const feeQuote = await getSessionFeeQuote();
        if (nationality && !hasValidDisplayCurrencyRate(nationality, ratesMap)) {
          throw new Error('SESSION_FEE_CURRENCY_UNAVAILABLE');
        }
        const feeConfirmed = await requestSessionFeeConfirmation(tr('scenarioFeeConfirmation', {
          amount: formatCurrency(feeQuote.amountChf),
          business: selectedBusiness.busName || selectedBusiness.BusKntct,
        }));
        if (!feeConfirmed) return;

        const activeSessions = sessionHistory.filter(item => item.status === 'ACTIVE');
        const next: Session = {
          businessAccount: selectedBusiness.BusKntct,
          businessName: selectedBusiness.busName,
          periodStart,
          periodEnd,
          goal,
          organizationId: selectedOrganizationId || undefined,
          sharedCost: numberValue(sharedCost),
          sharedCostAllocation,
          batches: [],
          removedBatchAdIds: [],
        };
        const result: any = await client.graphql({
          query: createIntelliSokoSession,
          variables: {
            input: {
              ownerSub,
              businessAccount: next.businessAccount,
              businessName: next.businessName,
              periodStart: start.toISOString(),
              periodEnd: end.toISOString(),
              goal: next.goal.toUpperCase(),
              status: 'DRAFT',
              organizationId: next.organizationId,
              sharedCostAllocationMethod: next.sharedCostAllocation,
              sharedCost: next.sharedCost,
            },
          },
        });
        const cloudSession = result?.data?.createIntelliSokoSession;
        if (!cloudSession?.id) throw new Error('New IntelliSoko session was not confirmed');
        try {
          const charged = await chargeSessionFee(feeQuote);
          if (!charged) {
            const deleteResult: any = await client.graphql({
              query: deleteIntelliSokoSession,
              variables: { input: { id: cloudSession.id } },
            });
            if (!deleteResult?.data?.deleteIntelliSokoSession?.id) {
              throw new Error('Uncharged IntelliSoko draft could not be removed');
            }
            return;
          }
        } catch (error) {
          const code = error instanceof Error ? error.message : '';
          if (code !== 'SESSION_FEE_REFUND_FAILED') {
            const deleteResult: any = await client.graphql({
              query: deleteIntelliSokoSession,
              variables: { input: { id: cloudSession.id } },
            });
            if (!deleteResult?.data?.deleteIntelliSokoSession?.id) {
              throw new Error('Uncharged IntelliSoko draft could not be removed');
            }
          }
          throw error;
        }

        let activated = false;
        try {
          const activationResult: any = await client.graphql({
            query: updateIntelliSokoSession,
            variables: { input: { id: cloudSession.id, status: 'ACTIVE' } },
          });
          activated = Boolean(activationResult?.data?.updateIntelliSokoSession?.id);
          if (!activated) throw new Error('IntelliSoko session activation was not confirmed');
        } catch (activationError) {
          console.error('Fee charged, but the new intelliSoko session remains a draft:', activationError);
        }

        const createdSession: Session = { ...next, cloudId: cloudSession.id };
        setSession(createdSession);
        setSelectedSessionId(cloudSession.id);
        try {
          await AsyncStorage.setItem(`intelliSoko:session:${next.businessAccount}`, JSON.stringify(createdSession));
        } catch (storageError) {
          console.error('Could not cache newly created intelliSoko session:', storageError);
        }

        const closedSessionIds = new Set<string>();
        let previousSessionCloseFailed = false;
        if (activated) {
          for (const activeSession of activeSessions) {
            try {
              const closeResult: any = await client.graphql({
                query: updateIntelliSokoSession,
                variables: { input: { id: activeSession.id, status: 'CLOSED' } },
              });
              if (!closeResult?.data?.updateIntelliSokoSession?.id) {
                throw new Error(`IntelliSoko session ${activeSession.id} could not be closed`);
              }
              closedSessionIds.add(activeSession.id);
            } catch (closeError) {
              previousSessionCloseFailed = true;
              console.error('New intelliSoko session was created, but a previous session could not be closed:', closeError);
            }
          }
        }

        setSessionHistory(previous => [{
          id: cloudSession.id,
          businessAccount: next.businessAccount,
          businessName: next.businessName,
          periodStart: start.toISOString(),
          periodEnd: end.toISOString(),
          goal: next.goal.toUpperCase(),
          status: activated ? 'ACTIVE' : 'DRAFT',
          createdAt: cloudSession.createdAt,
          updatedAt: cloudSession.updatedAt,
        }, ...previous
          .filter(item => item.id !== cloudSession.id)
          .map(item => closedSessionIds.has(item.id) ? { ...item, status: 'CLOSED' } : item)]);

        if (!activated) {
          Alert.alert(tr('title'), tr('sessionSavedAsDraft'));
        } else if (previousSessionCloseFailed) {
          Alert.alert(tr('title'), tr('previousSessionCloseFailed'));
        }
      } catch (error) {
        console.error('Failed to start new intelliSoko session:', error);
        const code = error instanceof Error ? error.message : '';
        if (code.startsWith('SESSION_FEE_')) {
          showSessionFeeError(error);
        } else {
          Alert.alert(tr('title'), tr('newSessionFailed'));
        }
      } finally {
        sessionActionInFlight.current = false;
        setCreatingSession(false);
      }
    };

    if (session) {
      Alert.alert(
        tr('newSession'),
        tr('newSessionConfirm'),
        [
          { text: tr('cancel'), style: 'cancel' },
          { text: tr('newSession'), onPress: () => void createSession() },
        ],
      );
    } else {
      void createSession();
    }
  };

  const deleteSessionRecords = async (
    sessionId: string,
    listQuery: any,
    listField: string,
    deleteQuery: any,
    deleteField: string,
  ) => {
    let nextToken: string | null = null;
    do {
      const result: any = await client.graphql({
        query: listQuery,
        variables: {
          filter: { sessionId: { eq: sessionId } },
          limit: 500,
          nextToken,
        },
      });
      const page = result?.data?.[listField];
      if (!page || !Array.isArray(page.items)) {
        throw new Error(`Could not load ${listField} for session ${sessionId}`);
      }
      for (const record of page.items) {
        if (!record?.id) throw new Error(`A record in ${listField} is missing its ID`);
        const deletion: any = await client.graphql({
          query: deleteQuery,
          variables: { input: { id: record.id } },
        });
        if (!deletion?.data?.[deleteField]?.id) {
          throw new Error(`Could not delete record ${record.id} from ${listField}`);
        }
      }
      nextToken = page.nextToken || null;
    } while (nextToken);
  };

  const deleteSessionSellerMemories = async (item: SessionHistoryItem) => {
    if (!ownerSub) throw new Error('The session owner is unavailable');
    let nextToken: string | null = null;
    do {
      const result: any = await client.graphql({
        query: listIntelliSokoSellerMemories,
        variables: {
          filter: {
            ownerSub: { eq: ownerSub },
            businessId: { eq: item.businessAccount },
          },
          limit: 500,
          nextToken,
        },
      });
      const page = result?.data?.listIntelliSokoSellerMemories;
      if (!page || !Array.isArray(page.items)) {
        throw new Error(`Could not load IntelliSoko seller memories for session ${item.id}`);
      }
      for (const memory of page.items) {
        if (memory?.sourceId !== item.id) continue;
        if (!memory.id) throw new Error('An IntelliSoko seller memory is missing its ID');
        const deletion: any = await client.graphql({
          query: deleteIntelliSokoSellerMemory,
          variables: { input: { id: memory.id } },
        });
        if (!deletion?.data?.deleteIntelliSokoSellerMemory?.id) {
          throw new Error(`Could not delete seller memory ${memory.id}`);
        }
      }
      nextToken = page.nextToken || null;
    } while (nextToken);
  };

  const deleteQueuedSessionSales = async (item: SessionHistoryItem) => {
    if (!ownerSub) throw new Error('The session owner is unavailable');
    let nextToken: string | null = null;
    do {
      const result: any = await client.graphql({
        query: listIntelliSokoOfflineQueues,
        variables: {
          filter: {
            ownerSub: { eq: ownerSub },
            businessAccount: { eq: item.businessAccount },
            status: { eq: 'QUEUED' },
          },
          limit: 500,
          nextToken,
        },
      });
      const page = result?.data?.listIntelliSokoOfflineQueues;
      if (!page || !Array.isArray(page.items)) {
        throw new Error(`Could not load queued IntelliSoko sales for session ${item.id}`);
      }
      for (const queued of page.items) {
        if (queued?.action !== 'RECORD_SALE') continue;
        const payload = typeof queued.payload === 'string' ? JSON.parse(queued.payload) : queued.payload;
        if (payload?.sessionId !== item.id) continue;
        if (!queued.id) throw new Error('A queued IntelliSoko sale is missing its ID');
        const deletion: any = await client.graphql({
          query: deleteIntelliSokoOfflineQueue,
          variables: { input: { id: queued.id } },
        });
        if (!deletion?.data?.deleteIntelliSokoOfflineQueue?.id) {
          throw new Error(`Could not delete queued sale ${queued.id}`);
        }
      }
      nextToken = page.nextToken || null;
    } while (nextToken);
  };

  const removeSavedSession = async (item: SessionHistoryItem) => {
    if (!item.id || deletingSessionId) return;
    setDeletingSessionId(item.id);
    const isCurrentSession = selectedSessionId === item.id || session?.cloudId === item.id;
    try {
      if (isCurrentSession) {
        await AsyncStorage.removeItem(`intelliSoko:session:${item.businessAccount}`);
      }
      await deleteQueuedSessionSales(item);
      await deleteSessionSellerMemories(item);
      await deleteSessionRecords(
        item.id,
        listIntelliSokoSaleEvents,
        'listIntelliSokoSaleEvents',
        deleteIntelliSokoSaleEvent,
        'deleteIntelliSokoSaleEvent',
      );
      await deleteSessionRecords(
        item.id,
        listIntelliSokoBatchOutcomes,
        'listIntelliSokoBatchOutcomes',
        deleteIntelliSokoBatchOutcome,
        'deleteIntelliSokoBatchOutcome',
      );
      await deleteSessionRecords(
        item.id,
        listIntelliSokoRecommendations,
        'listIntelliSokoRecommendations',
        deleteIntelliSokoRecommendation,
        'deleteIntelliSokoRecommendation',
      );
      await deleteSessionRecords(
        item.id,
        listIntelliSokoScenarioRuns,
        'listIntelliSokoScenarioRuns',
        deleteIntelliSokoScenarioRun,
        'deleteIntelliSokoScenarioRun',
      );
      await deleteSessionRecords(
        item.id,
        listIntelliSokoBatches,
        'listIntelliSokoBatches',
        deleteIntelliSokoBatch,
        'deleteIntelliSokoBatch',
      );
      const result: any = await client.graphql({
        query: deleteIntelliSokoSession,
        variables: { input: { id: item.id } },
      });
      if (!result?.data?.deleteIntelliSokoSession?.id) {
        throw new Error(`Deletion of IntelliSoko session ${item.id} was not confirmed`);
      }

      const remainingSessions = sessionHistory.filter(historyItem => historyItem.id !== item.id);
      setSessionHistory(remainingSessions);
      if (isCurrentSession) {
        setSession(null);
        const nextSession = remainingSessions.find(historyItem => historyItem.status === 'ACTIVE')
          || remainingSessions[0];
        setSelectedSessionId(nextSession?.id || '');
        setSessionReloadKey(value => value + 1);
      }
    } catch (error) {
      console.error('Failed to delete intelliSoko session:', error);
      Alert.alert(tr('title'), tr('deleteSessionFailed'));
    } finally {
      setDeletingSessionId('');
    }
  };

  const confirmDeleteSession = (item: SessionHistoryItem) => {
    Alert.alert(
      tr('deleteSession'),
      tr('deleteSessionConfirm'),
      [
        { text: tr('cancel'), style: 'cancel' },
        {
          text: tr('deleteSession'),
          style: 'destructive',
          onPress: () => void removeSavedSession(item),
        },
      ],
    );
  };

  const addAdToSession = async (ad: SokoAd) => {
    if (!selectedBusiness) return false;
    const existing = session?.batches.find(batch => batch.adId === ad.id);
    if (existing || pendingAdAdds.current.has(ad.id)) {
      if (!existing) return false;
      Alert.alert(tr('title'), tr('itemAlreadyInSession'));
      return false;
    }
    pendingAdAdds.current.add(ad.id);
    setAddingAdIds(previous => new Set(previous).add(ad.id));
    const createdAt = new Date().toISOString();
    const batch: Batch = {
      localId: String(uuid.v4()),
      adId: ad.id,
      createdAt,
      salesStartAt: session?.removedBatchAdIds?.includes(ad.id) ? createdAt : undefined,
      name: ad.sokoname,
      itemCode: ad.itemCodeBar || undefined,
      category: ad.businessType || undefined,
      quantityAcquired: 0,
      unitCost: 0,
      transportCost: 0,
      marketFees: 0,
      minimumPrice: 0,
      currentPrice: Number(ad.sokoprice) || 0,
    };
    const next: Session = session || {
      businessAccount: selectedBusiness.BusKntct,
      businessName: selectedBusiness.busName,
      periodStart,
      periodEnd,
      goal,
      organizationId: selectedOrganizationId || undefined,
      sharedCost: numberValue(sharedCost),
      sharedCostAllocation,
      batches: [],
      removedBatchAdIds: [],
    };
    try {
      return await saveSession({ ...next, periodStart, periodEnd, goal, batches: [...next.batches, batch] });
    } finally {
      pendingAdAdds.current.delete(ad.id);
      setAddingAdIds(previous => {
        const nextIds = new Set(previous);
        nextIds.delete(ad.id);
        return nextIds;
      });
    }
  };

  const updateBatch = async (adId: string, patch: Partial<Batch>) => {
    if (!session) return false;
    const currentBatch = session.batches.find(batch => batch.adId === adId);
    if (!currentBatch) return false;
    if (
      patch.quantityAcquired !== undefined
      && isIntelliSokoStockRecorded(currentBatch)
      && patch.quantityAcquired !== currentBatch.quantityAcquired
    ) {
      Alert.alert(tr('title'), tr('stockLocked'));
      return false;
    }
    if (
      isIntelliSokoStockRecorded(currentBatch)
      && Object.prototype.hasOwnProperty.call(patch, 'stockRecordedAt')
      && patch.stockRecordedAt !== currentBatch.stockRecordedAt
    ) {
      Alert.alert(tr('title'), tr('stockLocked'));
      return false;
    }
    return saveSession({
      ...session,
      batches: session.batches.map(batch => batch.adId === adId ? { ...batch, ...patch } : batch),
    });
  };

  const saveStartingStock = async (batch: Batch) => {
    if (isIntelliSokoStockRecorded(batch) || stockSaveInFlight.current.has(batch.adId)) return;
    const quantity = Number((stockDrafts[batch.adId] || '').trim());
    if (!Number.isFinite(quantity) || quantity <= 0) {
      Alert.alert(tr('title'), tr('guideInvalidInput'));
      return;
    }
    stockSaveInFlight.current.add(batch.adId);
    setSavingStockIds(previous => new Set(previous).add(batch.adId));
    try {
      const saved = await updateBatch(batch.adId, {
        quantityAcquired: quantity,
        stockRecordedAt: new Date().toISOString(),
      });
      if (!saved) Alert.alert(tr('title'), tr('stockSyncFailed'));
    } catch (error) {
      console.error('Failed to save intelliSoko starting stock:', error);
      Alert.alert(tr('title'), tr('stockSyncFailed'));
    } finally {
      stockSaveInFlight.current.delete(batch.adId);
      setSavingStockIds(previous => {
        const nextIds = new Set(previous);
        nextIds.delete(batch.adId);
        return nextIds;
      });
    }
  };

  const removeBatch = async (adId: string) => {
    if (!session) return;
    const batch = session.batches.find(item => item.adId === adId);
    if (!batch) return;

    Alert.alert(
      tr('removeItem'),
      tr('removeBatchConfirm', { item: batch.name }),
      [
        { text: tr('cancel'), style: 'cancel' },
        {
          text: tr('removeItem'),
          style: 'destructive',
          onPress: async () => {
            if (batchActionInFlight.current.has(adId)) return;
            batchActionInFlight.current.add(adId);
            setRemovingBatchIds(previous => new Set(previous).add(adId));
            try {
              if (batch.cloudId) {
                const result: any = await client.graphql({
                  query: updateIntelliSokoBatch,
                  variables: { input: { id: batch.cloudId, status: 'CANCELLED' } },
                });
                if (!result?.data?.updateIntelliSokoBatch?.id) {
                  throw new Error('Batch cancellation was not confirmed');
                }
              }
              await saveSession({
                ...session,
                removedBatchAdIds: Array.from(new Set([...(session.removedBatchAdIds || []), adId])),
                batches: session.batches.filter(item => item.adId !== adId),
              });
            } catch (error) {
              console.error('Failed to remove intelliSoko batch:', error);
              Alert.alert(tr('title'), tr('removeBatchFailed'));
            } finally {
              batchActionInFlight.current.delete(adId);
              setRemovingBatchIds(previous => {
                const nextIds = new Set(previous);
                nextIds.delete(adId);
                return nextIds;
              });
            }
          },
        },
      ],
    );
  };

  const analyticsForBatch = (batch: Batch) => uniqueAnalyticsRecords(analytics.filter(record =>
    record.recordType === 'REVENUE'
    && isRecordForBatch(record, batch)
    && new Date(record.occurredAt).getTime() >= parsePeriodInput(periodStart, 'start').getTime()
    && new Date(record.occurredAt).getTime() <= parsePeriodInput(periodEnd, 'end').getTime()
  ));

  const revenueForBatch = (batch: Batch) =>
    analyticsForBatch(batch).reduce((sum, record) => sum + (Number(record.amountKes) || 0), 0);

  const sharedCostForBatch = (batch: Batch, batchRevenue: number) => {
    const batches = session?.batches || [];
    return allocateIntelliSokoSharedCost(
      batches.map(candidate => ({
        id: candidate.adId,
        quantityAcquired: Number(candidate.quantityAcquired) || 0,
        revenue: candidate.adId === batch.adId ? batchRevenue : revenueForBatch(candidate),
      })),
      batch.adId,
      numberValue(sharedCost),
      sharedCostAllocation,
    );
  };

  const batchMetrics = (batch: Batch) => {
    const records = analyticsForBatch(batch);
    const recordedSales = aggregateIntelliSokoRecordedSales(records);
    const revenueKes = recordedSales.revenue;
    const demandForecast = forecastIntelliSokoDemand({
      quantityAcquired: batch.quantityAcquired,
      sales: records.map(record => ({
        quantity: Number(record.quantity) || 0,
        occurredAt: record.occurredAt,
      })),
      stockRecordedAt: batch.stockRecordedAt,
      legacyStockStartAt: batch.createdAt || undefined,
      periodStartAt: parsePeriodInput(periodStart, 'start').getTime(),
      periodEndAt: parsePeriodInput(periodEnd, 'end').getTime(),
      nowAt: Date.now(),
      requestedForecastHours: 0,
    });
    const quantitySold = recordedSales.quantitySold;
    const remaining = Math.max(0, batch.quantityAcquired - quantitySold);
    const periodElapsedHours = Math.max(0, (
      Math.min(Date.now(), parsePeriodInput(periodEnd, 'end').getTime())
      - parsePeriodInput(periodStart, 'start').getTime()
    ) / 3600000);
    const velocity = periodElapsedHours > 0
      ? quantitySold / periodElapsedHours
      : 0;
    const deadline = parsePeriodInput(periodEnd, 'end').getTime();
    const remainingHours = Math.max(0.25, (deadline - Date.now()) / 3600000);
    const requiredVelocity = remaining / remainingHours;
    const finishHours = velocity > 0 ? remaining / velocity : null;
    const allocatedSharedCost = sharedCostForBatch(batch, revenueKes);
    const profitMetrics = calculateIntelliSokoBatchProfit({
      revenue: revenueKes,
      quantityAcquired: batch.quantityAcquired,
      quantitySold,
      unitCost: batch.unitCost,
      transportCost: batch.transportCost,
      marketFees: batch.marketFees,
      allocatedSharedCost,
      hasUnmatchedRevenue: recordedSales.hasUnmatchedRevenue,
    });
    return {
      records,
      demandForecast,
      quantitySold,
      revenueKes,
      remaining,
      velocity,
      requiredVelocity,
      finishHours,
      itemCostPerUnit: profitMetrics.itemCostPerUnit,
      totalCost: profitMetrics.totalCost,
      profit: profitMetrics.profit,
    };
  };

  const toggleManualSaleForm = () => {
    if (manualSaleFormOpen) {
      setManualSaleFormOpen(false);
      return;
    }

    Alert.alert(
      tr('manualSaleDisclosureTitle'),
      tr('manualSaleDisclosureMessage'),
      [
        { text: tr('cancel'), style: 'cancel' },
        { text: tr('guideContinue'), onPress: () => setManualSaleFormOpen(true) },
      ],
    );
  };

  const recordManualSale = async () => {
    if (!selectedBusiness || !ownerSub || saleSaveInFlight.current || saving) return;
    const batch = session?.batches.find(item => item.adId === manualAdId);
    const quantity = numberValue(manualQuantity);
    const price = numberValue(manualPrice);
    if (!batch || quantity <= 0 || price <= 0) {
      Alert.alert(tr('title'), tr('validSaleInput'));
      return;
    }

    saleSaveInFlight.current = true;
    setSaving(true);
    let unitPriceBase = 0;
    try {
      try {
        unitPriceBase = await convertAmountToBase(price);
      } catch (error) {
        showCurrencyConversionError(error);
        return;
      }
      const batchReferenceId = batch.cloudId || batch.localId || batch.adId;
      const saleReference = `intellisoko-batch-${batchReferenceId}-${Date.now()}`;
      await saveBusinessPerformanceEntry({
        ownerSub,
        businessAccount: selectedBusiness.BusKntct,
        recordType: 'REVENUE',
        amountKes: unitPriceBase * quantity,
        originalAmount: price * quantity,
        currency: currencyCode,
        exchangeRateToKes: unitPriceBase / price,
        occurredAt: new Date().toISOString(),
        source: 'INTELLISOKO_MANUAL',
        sourceReference: saleReference,
        itemName: batch.name,
        quantity,
        fulfillmentType: 'PICKUP',
        latitude: undefined,
        longitude: undefined,
      });

      if (session?.cloudId && batch.cloudId) {
        await client.graphql({
          query: createIntelliSokoSaleEvent,
          variables: {
            input: {
              ownerSub,
              sessionId: session.cloudId,
              batchId: batch.cloudId,
              adId: batch.adId,
              businessAccount: selectedBusiness.BusKntct,
              itemName: batch.name,
              quantity,
              unitPrice: unitPriceBase,
              grossAmount: unitPriceBase * quantity,
              feesAndDiscounts: 0,
              netAmount: unitPriceBase * quantity,
              currency: 'CHF',
              source: 'INTELLISOKO_MANUAL',
              sourceReference: saleReference,
              paymentMethod: 'NISENTI',
              paymentStatus: 'RECORDED',
              occurredAt: new Date().toISOString(),
              recordedAt: new Date().toISOString(),
              matchingStatus: 'EXACT',
              matchingConfidence: 1,
              reconciliationStatus: 'CONFIRMED',
              idempotencyKey: saleReference,
            },
          },
        });
      }

      const result: any = await client.graphql({
        query: listBusinessPerformanceRecords,
        variables: { filter: { businessAccount: { eq: selectedBusiness.BusKntct } }, limit: 500 },
      });
      const refreshedAnalytics = (result?.data?.listBusinessPerformanceRecords?.items || []).filter(Boolean) as AnalyticsRecord[];
      setAnalytics(previous => uniqueAnalyticsRecords([
        ...refreshedAnalytics,
        ...previous.filter(record => record.businessAccount === selectedBusiness.BusKntct),
      ]));

      if (session?.cloudId && batch.cloudId) {
        const periodStartTime = parsePeriodInput(periodStart, 'start').getTime();
        const periodEndTime = parsePeriodInput(periodEnd, 'end').getTime();
        const quantitySold = refreshedAnalytics
          .filter(record =>
            record.recordType === 'REVENUE'
            && isRecordForBatch(record, batch)
            && new Date(record.occurredAt).getTime() >= periodStartTime
            && new Date(record.occurredAt).getTime() <= periodEndTime
          )
          .reduce((sum, record) => sum + (Number(record.quantity) || 0), 0);
        await client.graphql({
          query: updateIntelliSokoBatch,
          variables: {
            input: {
              id: batch.cloudId,
              quantitySold,
              quantityRemaining: Math.max(0, batch.quantityAcquired - quantitySold),
            },
          },
        });
      }
      setManualQuantity('1');
      setManualPrice('');
      Alert.alert(tr('saleRecordedTitle'), tr('saleRecordedMessage', { quantity, item: batch.name }));
    } catch (error) {
      console.error('Failed to record intelliSoko sale:', error);
      try {
        await NetInfo.fetch();
        const batchReferenceId = batch.cloudId || batch.localId || batch.adId;
        const offlineReference = `intellisoko-batch-${batchReferenceId}-${Date.now()}`;
        await client.graphql({
          query: createIntelliSokoOfflineQueue,
          variables: {
            input: {
              ownerSub,
              businessAccount: selectedBusiness.BusKntct,
              action: 'RECORD_SALE',
              payload: JSON.stringify({ sessionId: session?.cloudId, batchId: batch.cloudId, adId: batch.adId, itemName: batch.name, quantity, price, basePrice: unitPriceBase, nationality, currencyCode, occurredAt: new Date().toISOString() }),
              idempotencyKey: offlineReference,
              status: 'QUEUED',
              attempts: 0,
              lastError: error instanceof Error ? error.message : 'Unknown offline synchronization error',
            },
          },
        });
        Alert.alert(tr('saleQueuedTitle'), tr('saleQueuedMessage'));
      } catch (queueError) {
        console.error('Failed to queue intelliSoko sale:', queueError);
        Alert.alert(tr('title'), tr('saleQueueFailed'));
      }
    } finally {
      setSaving(false);
      saleSaveInFlight.current = false;
    }
  };

  const showSessionFeeError = (error: unknown) => {
    const code = error instanceof Error ? error.message : '';
    const translationKey = code === 'SESSION_FEE_SETTINGS_UNAVAILABLE'
      ? 'scenarioFeeUnavailable'
      : code === 'SESSION_FEE_CHANGED'
        ? 'scenarioFeeChanged'
        : code === 'SESSION_FEE_INSUFFICIENT'
          ? 'scenarioFeeInsufficient'
          : code === 'SESSION_FEE_REFUND_FAILED'
            ? 'scenarioFeeRefundFailed'
            : code === 'SESSION_FEE_CURRENCY_UNAVAILABLE'
              ? 'scenarioFeeCurrencyUnavailable'
              : 'scenarioFeeFailed';
    console.error('Failed to process intelliSoko session fee:', error);
    Alert.alert(tr('title'), tr(translationKey));
  };

  const showScenarioFeeError = (error: unknown) => {
    const code = error instanceof Error ? error.message : '';
    const translationKey = code === 'SESSION_FEE_SETTINGS_UNAVAILABLE'
      ? 'scenarioTestFeeUnavailable'
      : code === 'SESSION_FEE_CHANGED'
        ? 'scenarioTestFeeChanged'
        : code === 'SESSION_FEE_INSUFFICIENT'
          ? 'scenarioTestFeeInsufficient'
          : code === 'SESSION_FEE_REFUND_FAILED'
            ? 'scenarioTestFeeRefundFailed'
            : code === 'SESSION_FEE_CURRENCY_UNAVAILABLE'
              ? 'scenarioTestFeeCurrencyUnavailable'
              : 'scenarioTestFeeFailed';
    console.error('Failed to process intelliSoko scenario test fee:', error);
    Alert.alert(tr('title'), tr(translationKey));
  };

  const closeBatch = async (batch: Batch) => {
    if (!session?.cloudId || !batch.cloudId || !ownerSub) return;
    const metrics = batchMetrics(batch);
    if (metrics.profit === null) {
      Alert.alert(tr('title'), tr('profitUnavailable'));
      return;
    }
    Alert.alert(
      tr('closeBatchTitle'),
      tr('closeBatchConfirm', { item: batch.name }),
      [
        { text: tr('cancel'), style: 'cancel' },
        {
          text: tr('close'), style: 'destructive',
          onPress: async () => {
            if (batchActionInFlight.current.has(batch.adId)) return;
            batchActionInFlight.current.add(batch.adId);
            setClosingBatchIds(previous => new Set(previous).add(batch.adId));
            try {
              await client.graphql({
                query: createIntelliSokoBatchOutcome,
                variables: {
                  input: {
                    ownerSub,
                    sessionId: session.cloudId,
                    batchId: batch.cloudId,
                    actualQuantitySold: metrics.quantitySold,
                    actualQuantityRemaining: metrics.remaining,
                    actualQuantityWasted: metrics.remaining,
                    actualRevenue: metrics.revenueKes,
                    actualCost: metrics.totalCost,
                    actualProfitOrLoss: metrics.revenueKes - metrics.totalCost,
                    forecastVariance: JSON.stringify({ finishHours: metrics.finishHours, requiredVelocity: metrics.requiredVelocity }),
                    closedAt: new Date().toISOString(),
                  },
                },
              });
              await client.graphql({
                query: updateIntelliSokoBatch,
                variables: { input: { id: batch.cloudId, status: 'CLOSED', quantitySold: metrics.quantitySold, quantityRemaining: 0, quantityWasted: metrics.remaining } },
              });
              Alert.alert(tr('title'), tr('batchClosedMessage', { item: batch.name }));
            } catch (error) {
              console.error('Failed to close intelliSoko batch:', error);
              Alert.alert(tr('title'), tr('closeBatchFailed'));
            } finally {
              batchActionInFlight.current.delete(batch.adId);
              setClosingBatchIds(previous => {
                const nextIds = new Set(previous);
                nextIds.delete(batch.adId);
                return nextIds;
              });
            }
          },
        },
      ],
    );
  };

  const portfolio = useMemo(() => {
    if (!session) return { remaining: 0, revenue: 0, profit: 0, sold: 0, cost: 0 };
    if (!session.batches.length) {
      const sessionSharedCost = numberValue(sharedCost);
      return {
        remaining: 0,
        revenue: 0,
        profit: -sessionSharedCost,
        sold: 0,
        cost: sessionSharedCost,
      };
    }
    const initial: { remaining: number; revenue: number; profit: number | null; sold: number; cost: number } = {
      remaining: 0,
      revenue: 0,
      profit: 0,
      sold: 0,
      cost: 0,
    };
    return session.batches.reduce((sum, batch) => {
      const metrics = batchMetrics(batch);
      return {
        remaining: sum.remaining + metrics.remaining,
        revenue: sum.revenue + metrics.revenueKes,
        profit: sum.profit === null || metrics.profit === null ? null : sum.profit + metrics.profit,
        sold: sum.sold + metrics.quantitySold,
        cost: sum.cost + metrics.totalCost,
      };
    }, initial);
  }, [session, analytics, periodStart, periodEnd, sharedCost, sharedCostAllocation]);

  const scenarioCards = useMemo(() => {
    if (!session) return [];
    const nowAt = Date.now();
    const periodStartAt = parsePeriodInput(periodStart, 'start').getTime();
    const periodEndAt = parsePeriodInput(periodEnd, 'end').getTime();
    const forecastHours = Math.max(0, (periodEndAt - nowAt) / 3600000);
    const products = session.batches.map(batch => {
      const currentPrice = Number(ads.find(ad => ad.id === batch.adId)?.sokoprice)
        || Number(batch.currentPrice)
        || 0;
      const selectedPrice = Math.max(0.01, Number(scenarioPrices[batch.adId] ?? currentPrice) || 0.01);
      const metrics = batchMetrics(batch);
      const forecast = forecastIntelliSokoScenarioDemand({
        quantityAcquired: batch.quantityAcquired,
        sales: metrics.records.map(record => ({
          quantity: Number(record.quantity) || 0,
          occurredAt: record.occurredAt,
        })),
        stockRecordedAt: batch.stockRecordedAt,
        legacyStockStartAt: batch.createdAt || undefined,
        periodStartAt,
        periodEndAt,
        nowAt,
        requestedForecastHours: forecastHours,
      });
      const history = uniqueAnalyticsRecords(analytics.filter(record =>
        record.recordType === 'REVENUE' && isRecordForBatch(record, batch),
      ));
      const priceObservations = history.flatMap(record => {
        const quantity = Number(record.quantity);
        const unitPrice = getIntelliSokoRecordedSaleUnitPrice(record);
        return unitPrice !== null
          ? [{ unitPrice, quantity }]
          : [];
      });
      const priceResponse = estimateIntelliSokoPriceResponse(
        priceObservations,
        currentPrice,
        selectedPrice,
      );
      const sensitivityElasticities = priceResponse.estimated
        ? {
          moreSensitive: priceResponse.elasticity ?? INTELLISOKO_FALLBACK_PRICE_ELASTICITIES.moreSensitive,
          base: priceResponse.elasticity ?? INTELLISOKO_FALLBACK_PRICE_ELASTICITIES.base,
          lessSensitive: priceResponse.elasticity ?? INTELLISOKO_FALLBACK_PRICE_ELASTICITIES.lessSensitive,
        }
        : INTELLISOKO_FALLBACK_PRICE_ELASTICITIES;
      const expectedSoldForElasticity = (elasticity: number) => Number(Math.min(
        forecast.remainingStock,
        forecast.expectedSold * (priceResponse.estimated
          ? priceResponse.multiplier
          : calculateIntelliSokoDemandMultiplier(currentPrice, selectedPrice, elasticity)),
      ).toFixed(1));
      const expectedSalesScenarios = {
        moreSensitive: expectedSoldForElasticity(sensitivityElasticities.moreSensitive),
        base: expectedSoldForElasticity(sensitivityElasticities.base),
        lessSensitive: expectedSoldForElasticity(sensitivityElasticities.lessSensitive),
      };
      const expectedRevenueScenarios = {
        moreSensitive: selectedPrice * expectedSalesScenarios.moreSensitive,
        base: selectedPrice * expectedSalesScenarios.base,
        lessSensitive: selectedPrice * expectedSalesScenarios.lessSensitive,
      };
      const historicalHighPrice = priceObservations.reduce(
        (maximum, observation) => Math.max(maximum, observation.unitPrice),
        0,
      );
      return {
        batch,
        currentPrice,
        selectedPrice,
        realizedProfit: metrics.profit,
        lowPrice: 0,
        highPrice: Math.max(currentPrice, historicalHighPrice),
        expectedSalesScenarios,
        expectedRevenueScenarios,
        sensitivityElasticities,
        expectedSold: expectedSalesScenarios.base,
        observedQuantitySold: forecast.observedQuantitySold,
        observedSaleCount: forecast.observedSaleCount,
        salesEvidenceTier: forecast.evidenceTier,
        observedVelocity: forecast.exposureHours > 0
          ? forecast.observedQuantitySold / forecast.exposureHours
          : 0,
        projectedVelocity: forecastHours > 0 ? expectedSalesScenarios.base / forecastHours : 0,
        expectedRemaining: Math.max(0, forecast.remainingStock - expectedSalesScenarios.base),
        expectedRevenue: expectedRevenueScenarios.base,
        directCostPerUnit: batch.quantityAcquired > 0
          ? (batch.transportCost + batch.marketFees) / batch.quantityAcquired
          : 0,
        priceResponseEstimated: priceResponse.estimated,
        priceResponseElasticity: priceResponse.elasticity,
        priceEvidenceCount: priceResponse.evidenceCount,
      };
    });
    const responseCases = ['moreSensitive', 'base', 'lessSensitive'] as const;
    return products.map(product => {
      const buildProjection = (responseCase: typeof responseCases[number]) => {
        const expectedSold = product.expectedSalesScenarios[responseCase];
        const expectedRevenue = product.expectedRevenueScenarios[responseCase];
        const projectedProfit = calculateIntelliSokoScenarioProfit({
          realizedProfit: product.realizedProfit,
          unitsSold: expectedSold,
          pricePerUnit: product.selectedPrice,
          unitCost: product.batch.unitCost,
          directCostPerUnit: product.directCostPerUnit,
        });
        return {
          expectedSold,
          expectedRevenue,
          projectedProfit,
          projectedVelocity: forecastHours > 0 ? expectedSold / forecastHours : 0,
        };
      };
      const projections = {
        moreSensitive: buildProjection('moreSensitive'),
        base: buildProjection('base'),
        lessSensitive: buildProjection('lessSensitive'),
      };
      const projectedProfits = responseCases.map(responseCase => projections[responseCase].projectedProfit);
      const expectedSales = responseCases.map(responseCase => projections[responseCase].expectedSold);
      const expectedRevenues = responseCases.map(responseCase => projections[responseCase].expectedRevenue);
      const projectedVelocities = responseCases.map(responseCase => projections[responseCase].projectedVelocity);
      const validProjectedProfits = projectedProfits.filter(
        (profit): profit is number => profit !== null && Number.isFinite(profit),
      );
      const baseProjection = projections.base;
      return {
        ...product,
        projections,
        expectedSold: baseProjection.expectedSold,
        expectedRevenue: baseProjection.expectedRevenue,
        projectedVelocity: baseProjection.projectedVelocity,
        projectedProfit: baseProjection.projectedProfit,
        expectedSalesRange: {
          low: Math.min(...expectedSales),
          high: Math.max(...expectedSales),
        },
        expectedRevenueRange: {
          low: Math.min(...expectedRevenues),
          high: Math.max(...expectedRevenues),
        },
        projectedVelocityRange: {
          low: Math.min(...projectedVelocities),
          high: Math.max(...projectedVelocities),
        },
        projectedProfitRange: validProjectedProfits.length === projectedProfits.length
          ? {
            low: Math.min(...validProjectedProfits),
            high: Math.max(...validProjectedProfits),
          }
          : null,
        lowPrice: product.realizedProfit === null || baseProjection.expectedSold <= 0
          ? product.batch.unitCost + product.directCostPerUnit
          : product.batch.unitCost
            + product.directCostPerUnit
            - product.realizedProfit / baseProjection.expectedSold,
      };
    });
  }, [
    session,
    ads,
    analytics,
    periodStart,
    periodEnd,
    sharedCost,
    sharedCostAllocation,
    scenarioPrices,
  ]);
  const portfolioForResponseCase = (responseCase: 'moreSensitive' | 'base' | 'lessSensitive') => (
    scenarioCards.reduce((totals, card) => ({
      expectedSold: totals.expectedSold + card.projections[responseCase].expectedSold,
      expectedRevenue: totals.expectedRevenue + card.projections[responseCase].expectedRevenue,
      projectedProfit: totals.projectedProfit === null || card.projections[responseCase].projectedProfit === null
        ? null
        : totals.projectedProfit + card.projections[responseCase].projectedProfit,
    }), { expectedSold: 0, expectedRevenue: 0, projectedProfit: 0 as number | null })
  );
  const portfolioProjections = {
    moreSensitive: portfolioForResponseCase('moreSensitive'),
    base: portfolioForResponseCase('base'),
    lessSensitive: portfolioForResponseCase('lessSensitive'),
  };
  const portfolioSales = Object.values(portfolioProjections).map(projection => projection.expectedSold);
  const portfolioRevenues = Object.values(portfolioProjections).map(projection => projection.expectedRevenue);
  const portfolioProfits = Object.values(portfolioProjections).map(projection => projection.projectedProfit);
  const validPortfolioProfits = portfolioProfits.filter(
    (profit): profit is number => profit !== null && Number.isFinite(profit),
  );
  const scenarioPortfolio = {
    ...portfolioProjections.base,
    expectedSoldRange: { low: Math.min(...portfolioSales), high: Math.max(...portfolioSales) },
    expectedRevenueRange: { low: Math.min(...portfolioRevenues), high: Math.max(...portfolioRevenues) },
    projectedProfitRange: validPortfolioProfits.length === portfolioProfits.length
      ? { low: Math.min(...validPortfolioProfits), high: Math.max(...validPortfolioProfits) }
      : null,
  };

  useEffect(() => {
    if (!__DEV__ || !session) return;

    const nowAt = Date.now();
    const periodStartAt = parsePeriodInput(periodStart, 'start').getTime();
    const periodEndAt = parsePeriodInput(periodEnd, 'end').getTime();
    const forecastHours = Math.max(0, (periodEndAt - nowAt) / 3600000);
    const businessRecords = analytics.filter(record => record.businessAccount === session.businessAccount);
    const businessRevenueRecords = businessRecords.filter(record => record.recordType === 'REVENUE');
    const recordTypeCounts: Record<string, number> = {};
    businessRecords.forEach(record => {
      const recordType = record.recordType || 'UNKNOWN';
      recordTypeCounts[recordType] = (recordTypeCounts[recordType] || 0) + 1;
    });
    const diagnosticRecords = businessRecords.map((record, recordIndex) => ({
      recordIndex,
      recordType: record.recordType,
      source: record.source,
      itemName: record.itemName || null,
      category: record.category || null,
      occurredAt: record.occurredAt,
      quantity: record.quantity ?? null,
      storedAmountChf: record.amountKes,
      feesChf: record.feesKes ?? null,
      originalAmount: record.originalAmount ?? null,
      currency: record.currency || null,
      unitPriceChf: record.recordType === 'REVENUE'
        ? getIntelliSokoRecordedSaleUnitPrice(record)
        : null,
    }));
    const diagnostics = session.batches.map(batch => {
      const recordMatches = businessRecords.map((record, recordIndex) => {
        const match = getRecordBatchMatch(record, batch);
        const occurredAt = new Date(record.occurredAt).getTime();
        const withinSessionPeriod = Number.isFinite(occurredAt)
          && occurredAt >= periodStartAt
          && occurredAt <= periodEndAt;
        return {
          recordIndex,
          batchMatch: match.matches,
          matchRule: match.matchRule,
          descriptionContainsItemCode: Boolean(
            batch.itemCode
            && record.description?.toLowerCase().includes(batch.itemCode.trim().toLowerCase()),
          ),
          withinSessionPeriod,
          includedInVelocityForecast: record.recordType === 'REVENUE'
            && match.matches
            && withinSessionPeriod,
          includedInPriceResponse: record.recordType === 'REVENUE' && match.matches,
        };
      });
      const velocityRecords = analyticsForBatch(batch);
      const priceHistory = uniqueAnalyticsRecords(businessRevenueRecords.filter(record =>
        isRecordForBatch(record, batch),
      ));
      const priceObservations = priceHistory.flatMap(record => {
        const unitPrice = getIntelliSokoRecordedSaleUnitPrice(record);
        const quantity = Number(record.quantity);
        return unitPrice !== null && Number.isFinite(quantity) && quantity > 0
          ? [{ unitPrice, quantity }]
          : [];
      });
      const forecast = forecastIntelliSokoScenarioDemand({
        quantityAcquired: batch.quantityAcquired,
        sales: velocityRecords.map(record => ({
          quantity: Number(record.quantity) || 0,
          occurredAt: record.occurredAt,
        })),
        stockRecordedAt: batch.stockRecordedAt,
        legacyStockStartAt: batch.createdAt || undefined,
        periodStartAt,
        periodEndAt,
        nowAt,
        requestedForecastHours: forecastHours,
      });
      const currentPrice = Number(ads.find(ad => ad.id === batch.adId)?.sokoprice)
        || Number(batch.currentPrice)
        || 0;
      const responseReadiness = estimateIntelliSokoPriceResponse(
        priceObservations,
        currentPrice,
        currentPrice * 0.9,
      );
      const observedPrices = priceObservations.map(observation => observation.unitPrice);
      const distinctObservedPrices = Array.from(new Set(observedPrices));
      const lowestObservedPrice = observedPrices.length ? Math.min(...observedPrices) : null;
      const highestObservedPrice = observedPrices.length ? Math.max(...observedPrices) : null;

      return {
        item: batch.name,
        salesRecordsForBusiness: businessRevenueRecords.length,
        recordMatches,
        matchedRecordsInSessionPeriod: velocityRecords.length,
        observedVelocityUnitsPerHour: forecast.exposureHours > 0
          ? forecast.observedQuantitySold / forecast.exposureHours
          : 0,
        validPriceObservations: priceObservations,
        priceResponseEvidence: {
          validObservationCount: priceObservations.length,
          distinctPriceCount: distinctObservedPrices.length,
          lowestPriceChf: lowestObservedPrice,
          highestPriceChf: highestObservedPrice,
          priceSpreadRatio: lowestObservedPrice && highestObservedPrice
            ? highestObservedPrice / lowestObservedPrice
            : null,
          estimatedAtTestPriceTenPercentBelowCurrent: responseReadiness.estimated,
          readinessResult: responseReadiness,
        },
        forecastInputs: {
          quantityAcquired: batch.quantityAcquired,
          historicalSalesQuantity: velocityRecords.reduce(
            (total, record) => total + Math.max(0, Number(record.quantity) || 0),
            0,
          ),
          stockRecordedAt: batch.stockRecordedAt || null,
          legacyStockStartAt: batch.createdAt || null,
          periodStart,
          periodEnd,
          requestedForecastHours: forecastHours,
        },
        forecastResult: forecast,
      };
    });

    const diagnosticLog = {
      analyticsRecordCount: analytics.length,
      selectedBusinessRecordCount: businessRecords.length,
      selectedBusinessRevenueRecordCount: businessRevenueRecords.length,
      recordTypeCounts,
      records: diagnosticRecords,
      itemDiagnostics: diagnostics,
    };
    console.log(
      '[IntelliSoko scenario] sales and price-response diagnostics\n'
      + JSON.stringify(diagnosticLog, null, 2),
    );
  }, [session, analytics, ads, periodStart, periodEnd]);

  useEffect(() => {
    if (!__DEV__ || !session || !Object.keys(scenarioPrices).length) return undefined;
    const logProjection = () => {
      scenarioProjectionLogAt.current = Date.now();
      const loggedPortfolio = scenarioCards.reduce((totals, card) => ({
        forecastUnits: totals.forecastUnits + card.expectedSold,
        projectedRevenueChf: totals.projectedRevenueChf + card.expectedRevenue,
        projectedProfitChf: totals.projectedProfitChf === null || card.projectedProfit === null
          ? null
          : totals.projectedProfitChf + card.projectedProfit,
      }), { forecastUnits: 0, projectedRevenueChf: 0, projectedProfitChf: 0 as number | null });
      const loggedPortfolioCases = {
        moreSensitive: portfolioProjections.moreSensitive,
        base: portfolioProjections.base,
        lessSensitive: portfolioProjections.lessSensitive,
      };
      const projectionLog = {
        draftPricesChf: scenarioPrices,
        items: scenarioCards.map(card => ({
          item: card.batch.name,
          currentPriceChf: card.currentPrice,
          testPriceChf: card.selectedPrice,
          quantityAcquired: card.batch.quantityAcquired,
          stockRecordedAt: card.batch.stockRecordedAt || null,
          observedUnits: card.observedQuantitySold,
          observedSalesRecords: card.observedSaleCount,
          observedUnitsPerHour: card.observedVelocity,
          availableStockUnits: card.expectedRemaining + card.expectedSold,
          sensitivityElasticities: card.sensitivityElasticities,
          projections: card.projections,
          priceResponseEstimated: card.priceResponseEstimated,
          priceEvidenceCount: card.priceEvidenceCount,
        })),
        portfolio: loggedPortfolio,
        portfolioSensitivityCases: loggedPortfolioCases,
      };
      console.log(
        '[IntelliSoko scenario] drag projection update\n'
        + JSON.stringify(projectionLog, null, 2),
      );
    };
    const delay = Math.max(0, 300 - (Date.now() - scenarioProjectionLogAt.current));
    if (delay === 0) {
      logProjection();
      return undefined;
    }
    const timer = setTimeout(logProjection, delay);
    return () => clearTimeout(timer);
  }, [session, scenarioPrices, scenarioCards]);

  const clearScenarioResetTimer = () => {
    if (scenarioResetTimer.current) clearTimeout(scenarioResetTimer.current);
    scenarioResetTimer.current = null;
  };
  const resetScenarioPrices = () => {
    clearScenarioResetTimer();
    setScenarioPrices({});
  };
  const updateScenarioPrice = (batch: Batch, price: number) => {
    const currentPrice = Number(ads.find(ad => ad.id === batch.adId)?.sokoprice)
      || Number(batch.currentPrice)
      || 0;
    const normalizedPrice = Math.max(0.01, Number(price) || 0.01);
    setScenarioPrices(previous => {
      const next = { ...previous };
      if (Math.abs(normalizedPrice - currentPrice) < 0.005) delete next[batch.adId];
      else next[batch.adId] = normalizedPrice;
      return next;
    });
    clearScenarioResetTimer();
    scenarioResetTimer.current = setTimeout(() => {
      scenarioResetTimer.current = null;
      setScenarioPrices({});
    }, 120000);
  };
  const scenarioSessionKey = `${selectedBusiness?.BusKntct || ''}:${session?.cloudId || session?.batches.map(batch => batch.adId).join(',') || ''}`;
  useEffect(() => {
    resetScenarioPrices();
  }, [scenarioSessionKey]);
  useEffect(() => () => clearScenarioResetTimer(), []);

  const recommendScenarioPrices = async () => {
    if (!session || !selectedBusiness || recommendationActionInFlight.current) return;
    const changedCards = scenarioCards.filter(card =>
      Math.abs(card.selectedPrice - card.currentPrice) >= 0.005,
    );
    if (!changedCards.length) {
      Alert.alert(tr('title'), tr('scenarioNoChanges'));
      resetScenarioPrices();
      return;
    }
    if (changedCards.some(card => card.projectedProfit === null)) {
      Alert.alert(tr('title'), tr('profitUnavailable'));
      return;
    }
    if (!session.cloudId || !ownerSub || changedCards.some(card => !card.batch.cloudId)) {
      Alert.alert(tr('title'), tr('scenarioSaveSessionFirst'));
      return;
    }

    recommendationActionInFlight.current = true;
    setRecommendingPrices(true);
    let feeCharged = false;
    const appliedAds: typeof changedCards = [];
    const appliedBatches: typeof changedCards = [];
    const createdRecommendations: string[] = [];
    try {
      const currentAds = await Promise.all(changedCards.map(async card => {
        const result: any = await client.graphql({
          query: getSokoAd,
          variables: { id: card.batch.adId },
        });
        const ad = result?.data?.getSokoAd;
        if (!ad?.id) throw new Error(`The current price for ${card.batch.name} could not be verified.`);
        return { card, ad, price: Number(ad.sokoprice) || 0 };
      }));
      const stalePrices = currentAds.filter(({ card, price }) => Math.abs(price - card.currentPrice) >= 0.005);
      if (stalePrices.length) {
        setAds(previous => previous.map(ad => {
          const current = currentAds.find(item => item.ad.id === ad.id);
          return current ? { ...ad, sokoprice: current.price } : ad;
        }));
        resetScenarioPrices();
        Alert.alert(tr('title'), tr('scenarioPriceChanged'));
        return;
      }

      const feeQuote = await getScenarioFeeQuote();
      if (nationality && !hasValidDisplayCurrencyRate(nationality, ratesMap)) {
        throw new Error('SESSION_FEE_CURRENCY_UNAVAILABLE');
      }
      const confirmed = await requestSessionFeeConfirmation(
        tr('scenarioRecommendationFeeConfirmation', {
          amount: formatCurrency(feeQuote.amountChf),
          business: selectedBusiness.busName || selectedBusiness.BusKntct,
        }),
        tr('scenarioTestFeeTitle'),
      );
      if (!confirmed || !await chargeSessionFee(feeQuote, tr('scenarioTestFeeTitle'))) return;
      feeCharged = feeQuote.amountChf > 0;

      for (const card of changedCards) {
        const adResult: any = await client.graphql({
          query: updateSokoAd,
          variables: {
            input: { id: card.batch.adId, sokoprice: card.selectedPrice },
            condition: { sokoprice: { eq: card.currentPrice } },
          },
        });
        if (!adResult?.data?.updateSokoAd?.id) {
          throw new Error(`The updated price for ${card.batch.name} was not confirmed.`);
        }
        appliedAds.push(card);

        const batchResult: any = await client.graphql({
          query: updateIntelliSokoBatch,
          variables: { input: { id: card.batch.cloudId, currentPrice: card.selectedPrice } },
        });
        if (!batchResult?.data?.updateIntelliSokoBatch?.id) {
          throw new Error(`The session price for ${card.batch.name} was not confirmed.`);
        }
        appliedBatches.push(card);
      }

      for (const card of changedCards) {
        const result: any = await client.graphql({
          query: createIntelliSokoRecommendation,
          variables: {
            input: {
              ownerSub,
              sessionId: session.cloudId,
              batchId: card.batch.cloudId,
              adId: card.batch.adId,
              businessAccount: selectedBusiness.BusKntct,
              goal: goal.toUpperCase(),
              recommendationType: 'SCENARIO_PRICE',
              currentPrice: card.currentPrice,
              recommendedPrice: card.selectedPrice,
              expectedUnitsSold: card.expectedSold,
              expectedUnitsRemaining: card.expectedRemaining,
              expectedRevenue: card.expectedRevenue,
              expectedProfit: card.projectedProfit,
              reasonCodes: [
                card.priceResponseEstimated
                  ? 'OBSERVED_SALES_PRICE_RESPONSE'
                  : 'ASSUMED_PRICE_SENSITIVITY_RANGE',
              ],
              explanation: card.priceResponseEstimated
                ? 'Directional unit-demand estimate from observed completed-sale prices and quantities.'
                : 'Base recommendation uses observed sales velocity with a clearly labelled assumed price-sensitivity range because completed-sale price history is insufficient.',
              assumptions: JSON.stringify({
                model: card.priceResponseEstimated
                  ? 'OBSERVED_SALE_PRICE_QUANTITY'
                  : 'ASSUMED_PRICE_SENSITIVITY_RANGE',
                priceResponseEstimated: card.priceResponseEstimated,
                observedPriceElasticity: card.priceResponseElasticity,
                assumedElasticities: card.priceResponseEstimated
                  ? null
                  : card.sensitivityElasticities,
                completedSalesUsed: card.priceEvidenceCount,
                upperPriceReference: card.highPrice,
                projections: card.projections,
              }),
              modelVersion: 'intellisoko-portfolio-v2',
              decision: 'APPROVED',
              approvedPrice: card.selectedPrice,
              approvedAt: new Date().toISOString(),
              appliedAt: new Date().toISOString(),
              previousPrice: card.currentPrice,
            },
          },
        });
        const recommendationId = result?.data?.createIntelliSokoRecommendation?.id;
        if (!recommendationId) {
          throw new Error(`The recommendation record for ${card.batch.name} was not confirmed.`);
        }
        createdRecommendations.push(recommendationId);
      }
    } catch (error) {
      const rollbackErrors: unknown[] = [];
      for (const recommendationId of createdRecommendations.reverse()) {
        try {
          const result: any = await client.graphql({
            query: deleteIntelliSokoRecommendation,
            variables: { input: { id: recommendationId } },
          });
          if (!result?.data?.deleteIntelliSokoRecommendation?.id) {
            throw new Error(`Recommendation rollback was not confirmed for ${recommendationId}.`);
          }
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
        }
      }
      for (const card of appliedBatches.reverse()) {
        try {
          const result: any = await client.graphql({
            query: updateIntelliSokoBatch,
            variables: {
              input: { id: card.batch.cloudId, currentPrice: card.currentPrice },
              condition: { currentPrice: { eq: card.selectedPrice } },
            },
          });
          if (!result?.data?.updateIntelliSokoBatch?.id) {
            throw new Error(`Session price rollback was not confirmed for ${card.batch.name}.`);
          }
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
        }
      }
      for (const card of appliedAds.reverse()) {
        try {
          const result: any = await client.graphql({
            query: updateSokoAd,
            variables: {
              input: { id: card.batch.adId, sokoprice: card.currentPrice },
              condition: { sokoprice: { eq: card.selectedPrice } },
            },
          });
          if (!result?.data?.updateSokoAd?.id) {
            throw new Error(`SokoAd price rollback was not confirmed for ${card.batch.name}.`);
          }
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
        }
      }
      console.error('Failed to apply IntelliSoko portfolio recommendation:', error);
      if (rollbackErrors.length) {
        console.error('One or more IntelliSoko recommendation rollback operations failed:', rollbackErrors);
      }
      if (error instanceof Error && error.message.startsWith('SESSION_FEE_')) {
        showScenarioFeeError(error);
      } else {
        Alert.alert(
          tr('title'),
          tr(rollbackErrors.length
            ? 'scenarioRecommendationRollbackFailed'
            : feeCharged
              ? 'scenarioRecommendationFailedCharged'
              : 'scenarioRecommendationFailed'),
        );
      }
      return;
    } finally {
      recommendationActionInFlight.current = false;
      setRecommendingPrices(false);
    }

    const updatedSession = {
      ...session,
      batches: session.batches.map(batch => {
        const card = changedCards.find(candidate => candidate.batch.adId === batch.adId);
        return card ? { ...batch, currentPrice: card.selectedPrice } : batch;
      }),
    };
    setAds(previous => previous.map(ad => {
      const card = changedCards.find(candidate => candidate.batch.adId === ad.id);
      return card ? { ...ad, sokoprice: card.selectedPrice } : ad;
    }));
    setSession(updatedSession);
    let cacheFailed = false;
    try {
      await AsyncStorage.setItem(`intelliSoko:session:${updatedSession.businessAccount}`, JSON.stringify(updatedSession));
    } catch (error) {
      console.error('Applied IntelliSoko prices could not be cached locally:', error);
      cacheFailed = true;
    }
    resetScenarioPrices();
    Alert.alert(
      tr('title'),
      cacheFailed
        ? tr('scenarioRecommendationCacheFailed')
        : tr('scenarioPricesApplied', { count: changedCards.length }),
    );
  };

  const decideRecommendation = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!latestRecommendation?.id || recommendationActionInFlight.current) return;
    recommendationActionInFlight.current = true;
    setDecidingRecommendation(true);
    try {
      await client.graphql({
        query: updateIntelliSokoRecommendation,
        variables: {
          input: {
            id: latestRecommendation.id,
            decision,
            approvedPrice: decision === 'APPROVED' ? latestRecommendation.recommendedPrice : undefined,
            approvedAt: decision === 'APPROVED' ? new Date().toISOString() : undefined,
          },
        },
      });
      if (decision === 'APPROVED') {
        const adResult: any = await client.graphql({
          query: updateSokoAd,
          variables: {
            input: { id: latestRecommendation.adId, sokoprice: latestRecommendation.recommendedPrice },
            condition: { sokoprice: { eq: latestRecommendation.currentPrice } },
          },
        });
        if (!adResult?.data?.updateSokoAd?.id) {
          throw new Error('The approved SokoAd price update was not confirmed.');
        }
        const approvedPrice = Number(latestRecommendation.recommendedPrice) || 0;
        const batch = session?.batches.find(candidate => candidate.adId === latestRecommendation.adId);
        if (batch?.cloudId) {
          await client.graphql({
            query: updateIntelliSokoBatch,
            variables: { input: { id: batch.cloudId, currentPrice: approvedPrice } },
          });
        }
        setAds(previous => previous.map(ad => ad.id === latestRecommendation.adId
          ? { ...ad, sokoprice: approvedPrice }
          : ad));
        if (session && batch) {
          const updatedSession = {
            ...session,
            batches: session.batches.map(candidate => candidate.adId === batch.adId
              ? { ...candidate, currentPrice: approvedPrice }
              : candidate),
          };
          setSession(updatedSession);
          await AsyncStorage.setItem(`intelliSoko:session:${updatedSession.businessAccount}`, JSON.stringify(updatedSession));
        }
        await client.graphql({
          query: updateIntelliSokoRecommendation,
          variables: {
            input: {
              id: latestRecommendation.id,
              appliedAt: new Date().toISOString(),
              previousPrice: latestRecommendation.currentPrice,
            },
          },
        });
      }
      setLatestRecommendation({ ...latestRecommendation, decision });
      Alert.alert(tr('title'), tr(decision === 'APPROVED' ? 'recommendationApproved' : 'recommendationRejected'));
    } catch (error) {
      console.error('Failed to record intelliSoko recommendation decision:', error);
      Alert.alert(tr('title'), tr('decisionSaveFailed'));
    } finally {
      recommendationActionInFlight.current = false;
      setDecidingRecommendation(false);
    }
  };

  const startGuidedSetup = () => {
    setDatePickerTarget(null);
    setGuidedStep('business');
    setGuidedBatchId('');
    setGuidedInput('');
    setGuidedError(false);
  };

  const selectGuidedProduct = async (ad: SokoAd) => {
    if (guidedActionInFlight.current) return;
    guidedActionInFlight.current = true;
    setGuidedBusy(true);
    setGuidedBusyAdId(ad.id);
    try {
      const existingBatch = session?.batches.find(batch => batch.adId === ad.id);
      if (!existingBatch) await addAdToSession(ad);
      setGuidedBatchId(ad.id);
      setGuidedInput(String(existingBatch?.quantityAcquired || ''));
      setGuidedError(false);
      setGuidedStep(existingBatch && isIntelliSokoStockRecorded(existingBatch) ? 'unitCost' : 'quantity');
    } catch (error) {
      console.error('Failed to select guided intelliSoko product:', error);
      Alert.alert(tr('title'), tr('stockSyncFailed'));
    } finally {
      guidedActionInFlight.current = false;
      setGuidedBusy(false);
      setGuidedBusyAdId('');
    }
  };

  const saveGuidedValue = async () => {
    if (!guidedStep) return;
    const value = Number(guidedInput.trim());
    if (!Number.isFinite(value) || value < 0 || (guidedStep === 'quantity' && value === 0)) {
      setGuidedError(true);
      return;
    }
    let storedValue: number;
    try {
      storedValue = guidedStep === 'quantity' ? value : await convertAmountToBase(value);
    } catch (error) {
      setGuidedError(true);
      showCurrencyConversionError(error);
      return;
    }

    if (guidedStep === 'sharedCost') {
      setSharedCost(String(storedValue));
      setGuidedError(false);
      setGuidedInput('');
      setGuidedStep('sharedCostAllocation');
      return;
    }

    if (!session || !guidedBatchId) return;
    const batch = session.batches.find(item => item.adId === guidedBatchId);
    if (!batch) return;
    const guidedFields: Partial<Record<GuidedSetupStep, keyof Batch>> = {
      quantity: 'quantityAcquired',
      unitCost: 'unitCost',
      transportCost: 'transportCost',
      marketFees: 'marketFees',
      minimumPrice: 'minimumPrice',
    };
    const batchField = guidedFields[guidedStep];
    if (!batchField) return;
    const saved = await updateBatch(guidedBatchId, guidedStep === 'quantity'
      ? { [batchField]: storedValue, stockRecordedAt: new Date().toISOString() }
      : { [batchField]: storedValue });
    if (!saved) {
      Alert.alert(tr('title'), tr('stockSyncFailed'));
      return;
    }
    setGuidedError(false);

    const currentIndex = GUIDED_SETUP_STEPS.indexOf(guidedStep);
    const nextStep = GUIDED_SETUP_STEPS[currentIndex + 1];
    setGuidedStep(nextStep || 'complete');
    setGuidedInput('');
  };

  const submitGuidedValue = async () => {
    if (guidedActionInFlight.current) return;
    guidedActionInFlight.current = true;
    setGuidedBusy(true);
    try {
      await saveGuidedValue();
    } catch (error) {
      console.error('Failed to save guided intelliSoko setup value:', error);
      Alert.alert(tr('title'), tr('stockSyncFailed'));
    } finally {
      guidedActionInFlight.current = false;
      setGuidedBusy(false);
    }
  };

  const guidedQuestionFields: Record<GuidedSetupStep, string> = {
    business: t.business,
    goal: t.goal,
    periodStart: tr('startDate'),
    periodEnd: tr('endDate'),
    sharedCost: t.sharedCosts,
    sharedCostAllocation: tr('allocateSharedCosts'),
    product: t.addItems,
    quantity: tr('startingStock'),
    unitCost: tr('unitCost'),
    transportCost: tr('transportCost'),
    marketFees: tr('marketFees'),
    minimumPrice: tr('minimumPrice'),
    complete: '',
  };
  const guidedQuestion = guidedStep && guidedStep !== 'complete'
    ? tr('guideQuestion', { field: guidedQuestionFields[guidedStep] })
    : '';
  const guidedPeriodEndpoint = guidedStep === 'periodStart' ? 'start' : 'end';
  const guidedPeriodValue = guidedPeriodEndpoint === 'start' ? periodStart : periodEnd;
  const guidedHint = guidedStep === 'periodStart' || guidedStep === 'periodEnd'
    ? tr('guideDateHint')
    : guidedStep === 'quantity'
      ? tr('guideQuantityHint')
      : guidedStep === 'sharedCost' || guidedStep === 'unitCost' || guidedStep === 'transportCost'
        || guidedStep === 'marketFees' || guidedStep === 'minimumPrice'
        ? tr('guideMoneyHint', { currency: inputCurrency })
        : tr('guideSelectHint');
  const guidedStepNumber = guidedStep ? GUIDED_SETUP_STEPS.indexOf(guidedStep) + 1 : 0;
  const commitCurrencyInput = async (value: string, onSave: (amount: number) => Promise<unknown>) => {
    const enteredAmount = Number(value.trim());
    if (!Number.isFinite(enteredAmount) || enteredAmount < 0) {
      Alert.alert(tr('title'), tr('guideInvalidInput'));
      return;
    }
    try {
      await onSave(await convertAmountToBase(enteredAmount));
    } catch (error) {
      showCurrencyConversionError(error);
    }
  };
  const commitBatchCurrencyInput = (adId: string, field: 'unitCost' | 'transportCost' | 'marketFees' | 'minimumPrice', value: string) => {
    void commitCurrencyInput(value, amount => updateBatch(adId, { [field]: amount }));
  };

  if (loading) {
    return <SafeAreaView style={styles.page}><View style={{ padding: 20 }}><ActivityIndicator size="small" color="#1678b9" /><Text style={{ marginTop: 8 }}>{tr('loading')}</Text></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t.title}</Text>
        <Text style={styles.subtitle}>{tr('subtitle')}</Text>

        {!guidedStep && (
          <>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityHint={tr('guideStartHint')}
              style={[styles.button, { backgroundColor: '#1678b9', marginBottom: 14 }]}
              onPress={startGuidedSetup}
            >
              <Text style={styles.buttonText}>{tr('guideStart')}</Text>
            </TouchableOpacity>
            <Text style={[styles.note, { marginBottom: 10 }]}>{tr('guideStartHint')}</Text>
          </>
        )}

        {guidedStep && (
          <View style={[styles.panel, styles.guidePanel]}>
            {guidedStep !== 'complete' ? (
              <>
                <Text style={styles.panelTitle}>{tr('guideTitle')}</Text>
                <Text style={styles.guideStep}>{tr('guideProgress', { step: guidedStepNumber, total: GUIDED_SETUP_STEPS.length })}</Text>
                <Text style={[styles.note, { marginBottom: 10 }]}>{guidedQuestion}</Text>
                <Text style={[styles.note, { marginBottom: 10 }]}>{guidedHint}</Text>

                {guidedStep === 'business' && (
                  <>
                    <View style={styles.row}>
                      {businesses.map(business => (
                        <TouchableOpacity
                          key={business.BusKntct}
                          style={[styles.chip, selectedBusiness?.BusKntct === business.BusKntct ? styles.chipActive : null]}
                          onPress={() => {
                            setSelectedBusiness(business);
                            setSelectedOrganizationId('');
                            setGuidedStep('goal');
                            setGuidedError(false);
                          }}
                        >
                          <Text style={[styles.chipText, selectedBusiness?.BusKntct === business.BusKntct ? styles.chipTextActive : null]}>{business.busName}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {!businesses.length && <Text style={styles.note}>{tr('noBusiness')}</Text>}
                  </>
                )}

                {guidedStep === 'goal' && (
                  <View style={styles.row}>
                    {(['profit', 'waste', 'cash', 'balanced'] as Session['goal'][]).map(item => (
                      <TouchableOpacity
                        key={item}
                        style={[styles.chip, goal === item ? styles.chipActive : null]}
                        onPress={() => {
                          setGoal(item);
                          setGuidedStep('periodStart');
                          setGuidedError(false);
                        }}
                      >
                        <Text style={[styles.chipText, goal === item ? styles.chipTextActive : null]}>{tr(`goal${item[0].toUpperCase()}${item.slice(1)}`)}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {(guidedStep === 'periodStart' || guidedStep === 'periodEnd') && (
                  <>
                    <Text style={styles.label}>{tr(guidedPeriodEndpoint === 'start' ? 'startDate' : 'endDate')}</Text>
                    <View style={styles.row}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={tr(guidedPeriodEndpoint === 'start' ? 'chooseStartDate' : 'chooseEndDate', { date: formatPeriodDate(guidedPeriodValue, guidedPeriodEndpoint) })}
                        accessibilityHint={tr('guideDateHint')}
                        onPress={() => setDatePickerTarget(guidedPeriodEndpoint === 'start' ? 'startDate' : 'endDate')}
                        style={[styles.input, { flexGrow: 1, justifyContent: 'center' }]}
                      >
                        <Text style={{ color: '#222', fontWeight: '700' }}>{formatPeriodDate(guidedPeriodValue, guidedPeriodEndpoint)}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`${tr(guidedPeriodEndpoint === 'start' ? 'startTime' : 'endTime')}: ${formatPeriodTime(guidedPeriodValue, guidedPeriodEndpoint)}`}
                        accessibilityHint={tr('guideDateHint')}
                        onPress={() => setDatePickerTarget(guidedPeriodEndpoint === 'start' ? 'startTime' : 'endTime')}
                        style={[styles.input, { justifyContent: 'center' }]}
                      >
                        <Text style={styles.note}>{tr(guidedPeriodEndpoint === 'start' ? 'startTime' : 'endTime')}</Text>
                        <Text style={{ color: '#222', fontWeight: '700' }}>{formatPeriodTime(guidedPeriodValue, guidedPeriodEndpoint)}</Text>
                      </TouchableOpacity>
                    </View>
                    {guidedError && <Text style={[styles.note, { color: '#b42318', marginTop: 8 }]}>{tr('guideInvalidPeriod')}</Text>}
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityHint={tr('guideContinueHint')}
                      style={[styles.button, { backgroundColor: '#1678b9' }]}
                      onPress={() => {
                        setGuidedError(false);
                        if (guidedStep === 'periodStart') {
                          setDatePickerTarget(null);
                          setGuidedStep('periodEnd');
                        } else if (parsePeriodInput(periodEnd, 'end').getTime() < parsePeriodInput(periodStart, 'start').getTime()) {
                          setGuidedError(true);
                        } else {
                          setDatePickerTarget(null);
                          setGuidedStep('sharedCost');
                        }
                      }}
                    >
                      <Text style={styles.buttonText}>{tr('guideContinue')}</Text>
                    </TouchableOpacity>
                    <Text style={styles.note}>{tr('guideContinueHint')}</Text>
                    {renderPeriodPicker()}
                  </>
                )}

                {guidedStep === 'sharedCostAllocation' && (
                  <View style={styles.row}>
                    {(['quantity', 'revenue', 'equal'] as Session['sharedCostAllocation'][]).map(item => (
                      <TouchableOpacity
                        key={item}
                        style={[styles.chip, sharedCostAllocation === item ? styles.chipActive : null]}
                        onPress={() => {
                          setSharedCostAllocation(item);
                          setGuidedStep('product');
                          setGuidedError(false);
                        }}
                      >
                        <Text style={[styles.chipText, sharedCostAllocation === item ? styles.chipTextActive : null]}>{tr(`allocation${item[0].toUpperCase()}${item.slice(1)}`)}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {guidedStep === 'product' && (
                  <>
                    <View style={styles.row}>
                      {ads.map(ad => {
                        const active = session?.batches.some(batch => batch.adId === ad.id);
                        return (
                          <TouchableOpacity
                            key={ad.id}
                            disabled={guidedBusy}
                            accessibilityState={{ busy: guidedBusyAdId === ad.id, disabled: guidedBusy }}
                            style={[styles.chip, active ? styles.chipActive : null, guidedBusy ? { opacity: 0.65 } : null]}
                            onPress={() => void selectGuidedProduct(ad)}
                          >
                            {guidedBusyAdId === ad.id
                              ? <ActivityIndicator size="small" color="#1678b9" />
                              : <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>{ad.sokoname} - {formatCurrency(Number(ad.sokoprice) || 0)}</Text>}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    {!ads.length && <Text style={styles.note}>{tr('noAds')}</Text>}
                  </>
                )}

                {['sharedCost', 'quantity', 'unitCost', 'transportCost', 'marketFees', 'minimumPrice'].includes(guidedStep) && (
                  <>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={guidedInput}
                      onChangeText={value => {
                        setGuidedInput(value);
                        setGuidedError(false);
                      }}
                      placeholder={guidedStep === 'quantity' ? '1' : '0'}
                      placeholderTextColor="#444"
                      accessibilityHint={guidedStep === 'quantity'
                        ? tr('guideQuantityHint')
                        : tr('guideMoneyHint', { currency: inputCurrency })}
                    />
                    {guidedStep !== 'quantity' && <Text style={[styles.note, { marginTop: 7 }]}>{tr('guideZeroIfNone')}</Text>}
                    {guidedError && <Text style={[styles.note, { color: '#b42318', marginTop: 8 }]}>{tr('guideInvalidInput')}</Text>}
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityState={{ busy: guidedBusy, disabled: guidedBusy }}
                      accessibilityHint={tr('guideContinueHint')}
                      disabled={guidedBusy}
                      style={[styles.button, { backgroundColor: guidedBusy ? '#aab8c2' : '#1678b9' }]}
                      onPress={() => void submitGuidedValue()}
                    >
                      {guidedBusy
                        ? <ActivityIndicator size="small" color="#ffffff" />
                        : <Text style={styles.buttonText}>{tr('guideContinue')}</Text>}
                    </TouchableOpacity>
                    <Text style={styles.note}>{tr('guideContinueHint')}</Text>
                  </>
                )}
              </>
            ) : (
              <>
                <Text style={styles.panelTitle}>{tr('guideCompleteTitle')}</Text>
                <Text style={styles.note}>
                  {tr('guideCompleteMessage', {
                    item: session?.batches.find(batch => batch.adId === guidedBatchId)?.name || '',
                    business: selectedBusiness?.busName || '',
                  })}
                </Text>
                <TouchableOpacity
                  style={[styles.button, { backgroundColor: '#1678b9' }]}
                  onPress={() => setGuidedStep(null)}
                >
                  <Text style={styles.buttonText}>{tr('guideFinish')}</Text>
                </TouchableOpacity>
              </>
            )}
            {guidedStep !== 'complete' && (
              <>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityHint={tr('guideFullHint')}
                  style={[styles.button, { backgroundColor: '#5d6d7a' }]}
                  onPress={() => {
                    setGuidedStep(null);
                    setDatePickerTarget(null);
                  }}
                >
                  <Text style={styles.buttonText}>{tr('guideSwitchToFull')}</Text>
                </TouchableOpacity>
                <Text style={styles.note}>{tr('guideFullHint')}</Text>
              </>
            )}
          </View>
        )}

        {!guidedStep && (
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>{t.business}</Text>
            <View style={styles.row}>
              {businesses.map(business => (
                <TouchableOpacity
                  key={business.BusKntct}
                  style={[styles.chip, selectedBusiness?.BusKntct === business.BusKntct ? styles.chipActive : null]}
                  onPress={() => setSelectedBusiness(business)}
                >
                  <Text style={[styles.chipText, selectedBusiness?.BusKntct === business.BusKntct ? styles.chipTextActive : null]}>{business.busName}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {!businesses.length && <Text style={styles.note}>{tr('noBusiness')}</Text>}
          </View>
        )}

        {!guidedStep && selectedBusiness && (
          <>
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>{tr('sessionHistory')}</Text>
              {sessionHistory.map(item => (
                <View key={item.id} style={[styles.row, { flexWrap: 'nowrap', alignItems: 'center' }]}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityHint={tr('openSessionHint')}
                    style={[
                      styles.chip,
                      selectedSessionId === item.id ? styles.chipActive : null,
                      { alignSelf: 'flex-start', flexShrink: 1 },
                    ]}
                    onPress={() => {
                      if (selectedSessionId === item.id) return;
                      setSession(null);
                      setSelectedSessionId(item.id);
                      setSessionReloadKey(value => value + 1);
                    }}
                  >
                    <Text style={[
                      styles.chipText,
                      selectedSessionId === item.id ? styles.chipTextActive : null,
                    ]}>
                      {`${formatPeriodDate(normalizePeriodInput(item.periodStart, 'start'), 'start')} ${formatPeriodTime(normalizePeriodInput(item.periodStart, 'start'), 'start')} – ${formatPeriodDate(normalizePeriodInput(item.periodEnd, 'end'), 'end')} ${formatPeriodTime(normalizePeriodInput(item.periodEnd, 'end'), 'end')} · ${tr(`sessionStatus${String(item.status || 'ACTIVE').toLowerCase().replace(/^\w/, letter => letter.toUpperCase())}`)}`}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={deletingSessionId === item.id ? tr('deletingSession') : tr('deleteSession')}
                    accessibilityHint={tr('deleteSessionConfirm')}
                    disabled={Boolean(deletingSessionId)}
                    style={{ width: 36, height: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}
                    onPress={() => confirmDeleteSession(item)}
                  >
                    {deletingSessionId === item.id
                      ? <ActivityIndicator size="small" color="#b42318" />
                      : <Ionicons name="close-circle" size={22} color="#b42318" />}
                  </TouchableOpacity>
                </View>
              ))}
              {!sessionHistory.length && <Text style={styles.note}>{tr('noPastSessions')}</Text>}
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ busy: creatingSession, disabled: creatingSession }}
                disabled={creatingSession}
                style={[styles.button, { backgroundColor: creatingSession ? '#aab8c2' : '#1678b9' }]}
                onPress={startNewSession}
              >
                {creatingSession
                  ? <ActivityIndicator size="small" color="#ffffff" />
                  : <Text style={styles.buttonText}>{tr('newSession')}</Text>}
              </TouchableOpacity>
              <Text style={styles.note}>{tr('openSessionHint')}</Text>
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>{t.organization}</Text>
              <View style={styles.row}>
                <TouchableOpacity
                  style={[styles.chip, !selectedOrganizationId ? styles.chipActive : null]}
                  onPress={() => {
                    setSelectedOrganizationId('');
                    setSelectedBusiness(selectedBusiness);
                  }}
                >
                  <Text style={[styles.chipText, !selectedOrganizationId ? styles.chipTextActive : null]}>{tr('singleBranch')}</Text>
                </TouchableOpacity>
                {organizations.map(organization => (
                  <TouchableOpacity
                    key={organization.id}
                    style={[styles.chip, selectedOrganizationId === organization.id ? styles.chipActive : null]}
                    onPress={() => {
                      setSelectedOrganizationId(organization.id);
                      const firstBranch = organization.branches[0];
                      if (firstBranch) setSelectedBusiness(firstBranch);
                    }}
                  >
                    <Text style={[styles.chipText, selectedOrganizationId === organization.id ? styles.chipTextActive : null]}>{organization.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {selectedOrganizationId && organizations.find(organization => organization.id === selectedOrganizationId)?.branches.map(branch => (
                <TouchableOpacity
                  key={branch.BusKntct}
                  style={[styles.chip, selectedBusiness?.BusKntct === branch.BusKntct ? styles.chipActive : null]}
                  onPress={() => setSelectedBusiness(branch)}
                >
                  <Text style={[styles.chipText, selectedBusiness?.BusKntct === branch.BusKntct ? styles.chipTextActive : null]}>{branch.busName}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>{t.period}</Text>
              <Text style={styles.label}>{tr('startDate')}</Text>
              <View style={styles.row}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={tr('chooseStartDate', { date: formatPeriodDate(periodStart, 'start') })}
                  accessibilityHint={tr('guideDateHint')}
                  onPress={() => setDatePickerTarget('startDate')}
                  style={[styles.input, { flexGrow: 1, justifyContent: 'center' }]}
                >
                  <Text style={{ color: '#222', fontWeight: '700' }}>{formatPeriodDate(periodStart, 'start')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`${tr('startTime')}: ${formatPeriodTime(periodStart, 'start')}`}
                  accessibilityHint={tr('guideDateHint')}
                  onPress={() => setDatePickerTarget('startTime')}
                  style={[styles.input, { justifyContent: 'center' }]}
                >
                  <Text style={styles.note}>{tr('startTime')}</Text>
                  <Text style={{ color: '#222', fontWeight: '700' }}>{formatPeriodTime(periodStart, 'start')}</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.label}>{tr('endDate')}</Text>
              <View style={styles.row}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={tr('chooseEndDate', { date: formatPeriodDate(periodEnd, 'end') })}
                  accessibilityHint={tr('guideDateHint')}
                  onPress={() => setDatePickerTarget('endDate')}
                  style={[styles.input, { flexGrow: 1, justifyContent: 'center' }]}
                >
                  <Text style={{ color: '#222', fontWeight: '700' }}>{formatPeriodDate(periodEnd, 'end')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`${tr('endTime')}: ${formatPeriodTime(periodEnd, 'end')}`}
                  accessibilityHint={tr('guideDateHint')}
                  onPress={() => setDatePickerTarget('endTime')}
                  style={[styles.input, { justifyContent: 'center' }]}
                >
                  <Text style={styles.note}>{tr('endTime')}</Text>
                  <Text style={{ color: '#222', fontWeight: '700' }}>{formatPeriodTime(periodEnd, 'end')}</Text>
                </TouchableOpacity>
              </View>
              {renderPeriodPicker()}
              <Text style={styles.label}>{t.sharedCosts}</Text>
              <CurrencyInput
                value={numberValue(sharedCost)}
                nationality={nationality}
                ratesMap={ratesMap}
                hint={tr('guideMoneyHint', { currency: inputCurrency })}
                onCommit={value => {
                  void commitCurrencyInput(value, async amount => {
                    setSharedCost(String(amount));
                    if (session) await saveSession({ ...session, sharedCost: amount });
                  });
                }}
              />
              <Text style={[styles.note, { marginTop: 6 }]}>{tr('guideMoneyHint', { currency: inputCurrency })}</Text>
              <Text style={styles.label}>{tr('allocateSharedCosts')}</Text>
              <View style={styles.row}>
                {(['quantity', 'revenue', 'equal'] as Session['sharedCostAllocation'][]).map(item => (
                  <TouchableOpacity
                    key={item}
                    style={[styles.chip, sharedCostAllocation === item ? styles.chipActive : null]}
                    onPress={() => setSharedCostAllocation(item)}
                  >
                    <Text style={[styles.chipText, sharedCostAllocation === item ? styles.chipTextActive : null]}>{tr(`allocation${item[0].toUpperCase()}${item.slice(1)}`)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>{t.goal}</Text>
              <View style={styles.row}>
                {(['profit', 'waste', 'cash', 'balanced'] as Session['goal'][]).map(item => (
                  <TouchableOpacity
                    key={item}
                    style={[styles.chip, goal === item ? styles.chipActive : null]}
                    onPress={() => setGoal(item)}
                  >
                    <Text style={[styles.chipText, goal === item ? styles.chipTextActive : null]}>{tr(`goal${item[0].toUpperCase()}${item.slice(1)}`)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {session && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ busy: savingPeriod, disabled: savingPeriod }}
                  accessibilityHint={tr('savePeriodHint')}
                  disabled={savingPeriod}
                  style={[styles.button, { backgroundColor: savingPeriod ? '#aab8c2' : '#1678b9' }]}
                  onPress={async () => {
                    if (parsePeriodInput(periodEnd, 'end').getTime() < parsePeriodInput(periodStart, 'start').getTime()) {
                      Alert.alert(tr('title'), tr('guideInvalidPeriod'));
                      return;
                    }
                    setSavingPeriod(true);
                    try {
                      await saveSession({ ...session, periodStart, periodEnd, goal, organizationId: selectedOrganizationId || undefined, sharedCost: numberValue(sharedCost), sharedCostAllocation });
                    } finally {
                      setSavingPeriod(false);
                    }
                  }}
                >
                  {savingPeriod
                    ? <ActivityIndicator size="small" color="#ffffff" />
                    : <Text style={styles.buttonText}>{t.savePeriod}</Text>}
                </TouchableOpacity>
              )}
              {session && <Text style={styles.note}>{tr('savePeriodHint')}</Text>}
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>{t.addItems}</Text>
              <Text style={[styles.note, { marginBottom: 8 }]}>{tr('addItemsHint')}</Text>
              {ads.map(ad => {
                const activeBatch = session?.batches.find(batch => batch.adId === ad.id);
                return (
                  <View key={ad.id} style={{ marginBottom: 8 }}>
                    <TouchableOpacity
                      disabled={addingAdIds.has(ad.id)}
                      accessibilityState={{ busy: addingAdIds.has(ad.id), disabled: addingAdIds.has(ad.id) }}
                      style={[styles.chip, activeBatch ? styles.chipActive : null, addingAdIds.has(ad.id) ? { opacity: 0.65 } : null]}
                      onPress={() => void addAdToSession(ad)}
                    >
                      {addingAdIds.has(ad.id)
                        ? <ActivityIndicator size="small" color="#1678b9" />
                        : <Text style={[styles.chipText, activeBatch ? styles.chipTextActive : null]}>{ad.sokoname} - {formatCurrency(Number(ad.sokoprice) || 0)}</Text>}
                    </TouchableOpacity>
                    {activeBatch && (
                      <View style={{ marginTop: 4 }}>
                        <Text style={styles.label}>{tr('startingStock')}</Text>
                        {isIntelliSokoStockRecorded(activeBatch) ? (
                          <>
                            <Text style={styles.note}>{activeBatch.quantityAcquired}</Text>
                            <Text style={styles.note}>{tr('stockLocked')}</Text>
                          </>
                        ) : (
                          <>
                            <TextInput
                              style={styles.input}
                              keyboardType="numeric"
                              value={stockDrafts[activeBatch.adId] ?? ''}
                              placeholder="1"
                              placeholderTextColor="#444"
                              onChangeText={value => setStockDrafts(previous => ({
                                ...previous,
                                [activeBatch.adId]: value,
                              }))}
                            />
                            <Text style={styles.note}>{tr('guideQuantityHint')}</Text>
                            <TouchableOpacity
                              accessibilityRole="button"
                              accessibilityState={{ busy: savingStockIds.has(activeBatch.adId), disabled: savingStockIds.has(activeBatch.adId) }}
                              disabled={savingStockIds.has(activeBatch.adId)}
                              style={[styles.button, { backgroundColor: savingStockIds.has(activeBatch.adId) ? '#aab8c2' : '#1678b9' }]}
                              onPress={() => void saveStartingStock(activeBatch)}
                            >
                              {savingStockIds.has(activeBatch.adId)
                                ? <ActivityIndicator size="small" color="#ffffff" />
                                : <Text style={styles.buttonText}>{tr('saveStock')}</Text>}
                            </TouchableOpacity>
                          </>
                        )}
                        <Text style={styles.note}>{tr('remaining')}: {batchMetrics(activeBatch).remaining}</Text>
                        <Text style={styles.note}>{tr('remainingStockHint')}</Text>
                      </View>
                    )}
                  </View>
                );
              })}
              {!ads.length && <Text style={styles.note}>{tr('noAds')}</Text>}
            </View>

            {session && (
              <>
                <View style={styles.panel}>
                  <Text style={styles.panelTitle}>{t.portfolio}</Text>
                  <View style={styles.row}>
                    <View style={styles.metric}><Text>{tr('unitsSold')}</Text><Text style={styles.metricValue}>{portfolio.sold}</Text></View>
                    <View style={styles.metric}><Text>{tr('unitsRemaining')}</Text><Text style={styles.metricValue}>{portfolio.remaining}</Text></View>
                    <View style={styles.metric}><Text>{tr('sessionSalesRevenue')}</Text><Text style={styles.metricValue}>{formatCurrency(portfolio.revenue)}</Text></View>
                    <View style={styles.metric}><Text>{tr('portfolioProfit')}</Text><Text style={styles.metricValue}>{portfolio.profit === null ? tr('profitUnavailableShort') : formatCurrency(portfolio.profit)}</Text></View>
                  </View>
                  <Text style={styles.note}>{tr('profitCostHint')}</Text>
                  {portfolio.profit === null && <Text style={[styles.note, { color: '#b42318' }]}>{tr('profitUnavailable')}</Text>}
                </View>

                {session.batches.map(batch => {
                  const metrics = batchMetrics(batch);
                  return (
                    <View key={batch.adId} style={styles.panel}>
                      <Text style={styles.panelTitle}>{batch.name}</Text>
                      <Text style={styles.label}>{tr('unitCost')}</Text>
                      <CurrencyInput value={batch.unitCost} nationality={nationality} ratesMap={ratesMap} hint={tr('guideMoneyHint', { currency: inputCurrency })} onCommit={value => commitBatchCurrencyInput(batch.adId, 'unitCost', value)} />
                      <Text style={styles.label}>{tr('transportCost')}</Text>
                      <CurrencyInput value={batch.transportCost} nationality={nationality} ratesMap={ratesMap} hint={tr('guideMoneyHint', { currency: inputCurrency })} onCommit={value => commitBatchCurrencyInput(batch.adId, 'transportCost', value)} />
                      <Text style={styles.label}>{tr('marketFees')}</Text>
                      <CurrencyInput value={batch.marketFees} nationality={nationality} ratesMap={ratesMap} hint={tr('guideMoneyHint', { currency: inputCurrency })} onCommit={value => commitBatchCurrencyInput(batch.adId, 'marketFees', value)} />
                      <Text style={styles.label}>{tr('minimumPrice')}</Text>
                      <CurrencyInput value={batch.minimumPrice} nationality={nationality} ratesMap={ratesMap} hint={tr('guideMoneyHint', { currency: inputCurrency })} onCommit={value => commitBatchCurrencyInput(batch.adId, 'minimumPrice', value)} />
                      <Text style={styles.note}>{tr('guideMoneyHint', { currency: inputCurrency })}</Text>

                      <View style={[styles.row, { marginTop: 10 }]}>
                        <View style={styles.metric}><Text>{tr('sold')}</Text><Text style={styles.metricValue}>{metrics.quantitySold}</Text></View>
                        <View style={styles.metric}><Text>{tr('remaining')}</Text><Text style={styles.metricValue}>{metrics.remaining}</Text></View>
                        <View style={styles.metric}><Text>{tr('velocityPerHour')}</Text><Text style={styles.metricValue}>{metrics.velocity.toFixed(1)}</Text></View>
                        <View style={styles.metric}><Text>{tr('requiredPerHour')}</Text><Text style={styles.metricValue}>{metrics.requiredVelocity.toFixed(1)}</Text></View>
                        <View style={styles.metric}><Text>{tr('landedCostPerUnit')}</Text><Text style={styles.metricValue}>{metrics.itemCostPerUnit === null ? tr('profitUnavailableShort') : formatCurrency(metrics.itemCostPerUnit)}</Text></View>
                        <View style={styles.metric}><Text>{tr('itemRevenue')}</Text><Text style={styles.metricValue}>{formatCurrency(metrics.revenueKes)}</Text></View>
                        <View style={styles.metric}><Text>{tr('itemProfit')}</Text><Text style={styles.metricValue}>{metrics.profit === null ? tr('profitUnavailableShort') : formatCurrency(metrics.profit)}</Text></View>
                      </View>
                      {metrics.profit === null && <Text style={[styles.note, { color: '#b42318' }]}>{tr('profitUnavailable')}</Text>}
                      <Text style={styles.note}>
                        {metrics.finishHours
                          ? `${tr('finishEstimate', { hours: metrics.finishHours.toFixed(1) })} `
                          : `${tr('salesNotStarted')} `}
                        {metrics.velocity < metrics.requiredVelocity ? tr('belowRequiredPace') : tr('atOrAboveRequiredPace')}
                      </Text>
                      <TouchableOpacity
                        accessibilityState={{ busy: closingBatchIds.has(batch.adId), disabled: closingBatchIds.has(batch.adId) || removingBatchIds.has(batch.adId) }}
                        disabled={closingBatchIds.has(batch.adId) || removingBatchIds.has(batch.adId)}
                        style={[styles.button, { backgroundColor: closingBatchIds.has(batch.adId) || removingBatchIds.has(batch.adId) ? '#aab8c2' : '#704d00' }]}
                        onPress={() => void closeBatch(batch)}
                      >
                        {closingBatchIds.has(batch.adId)
                          ? <ActivityIndicator size="small" color="#ffffff" />
                          : <Text style={styles.buttonText}>{t.closeBatch}</Text>}
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityState={{ busy: removingBatchIds.has(batch.adId), disabled: removingBatchIds.has(batch.adId) || closingBatchIds.has(batch.adId) }}
                        disabled={removingBatchIds.has(batch.adId) || closingBatchIds.has(batch.adId)}
                        style={[styles.button, { backgroundColor: removingBatchIds.has(batch.adId) || closingBatchIds.has(batch.adId) ? '#aab8c2' : '#b42318' }]}
                        onPress={() => void removeBatch(batch.adId)}
                      >
                        {removingBatchIds.has(batch.adId)
                          ? <ActivityIndicator size="small" color="#ffffff" />
                          : <Text style={styles.buttonText}>{tr('removeItem')}</Text>}
                      </TouchableOpacity>
                    </View>
                  );
                })}

                <View style={styles.panel}>
                  <Text style={styles.panelTitle}>{t.scenario}</Text>
                  <Text style={[styles.note, { marginBottom: 8 }]}>{tr('scenarioCardsHint')}</Text>
                  <Text style={styles.note}>{tr('scenarioZoneLegend')}</Text>
                  <Text style={[styles.note, { marginTop: 4 }]}>{tr('scenarioCurrentTestLegend')}</Text>
                  {scenarioCards.map(card => (
                    <View key={card.batch.adId} style={styles.scenarioCard}>
                      <Text style={styles.panelTitle}>{card.batch.name}</Text>
                      <View style={styles.row}>
                        <Text style={[styles.note, { marginRight: 12 }]}>
                          {tr('scenarioLowLabel')}: {formatCurrency(card.lowPrice)}
                        </Text>
                        <Text style={[styles.note, { marginRight: 12 }]}>
                          {tr('scenarioCurrentLabel')}: {formatCurrency(card.currentPrice)}
                        </Text>
                        <Text style={styles.note}>
                          {tr('scenarioHighLabel')}: {formatCurrency(card.highPrice)}
                        </Text>
                      </View>
                      <ScenarioPriceBar
                        price={card.selectedPrice}
                        currentPrice={card.currentPrice}
                        lowPrice={card.lowPrice}
                        highPrice={card.highPrice}
                        lowPriceLabel={tr('scenarioLowLabel')}
                        currentPriceLabel={tr('scenarioCurrentLabel')}
                        testPriceLabel={tr('scenarioTestPriceLabel')}
                        highPriceLabel={tr('scenarioHighLabel')}
                        formatCurrency={formatCurrency}
                        onPriceChange={price => updateScenarioPrice(card.batch, price)}
                        disabled={recommendingPrices}
                      />
                      <View style={[styles.row, { marginTop: 10 }]}>
                        <View style={styles.metric}>
                          <Text>{tr('scenarioEstimatedSales')}</Text>
                          <Text style={styles.metricValue}>
                            {tr('scenarioRangeWithBase', {
                              base: card.expectedSold.toFixed(1),
                              low: card.expectedSalesRange.low.toFixed(1),
                              high: card.expectedSalesRange.high.toFixed(1),
                            })}
                          </Text>
                        </View>
                        <View style={styles.metric}>
                          <Text>{tr('scenarioProjectedRevenue')}</Text>
                          <Text style={styles.metricValue}>
                            {tr('scenarioRangeWithBase', {
                              base: formatCurrency(card.expectedRevenue),
                              low: formatCurrency(card.expectedRevenueRange.low),
                              high: formatCurrency(card.expectedRevenueRange.high),
                            })}
                          </Text>
                        </View>
                        <View style={styles.metric}>
                          <Text>{tr('scenarioItemProfit')}</Text>
                          <Text style={[styles.metricValue, { color: !card.projectedProfitRange
                            ? '#667085'
                            : card.projectedProfitRange.low < 0 ? '#b42318' : '#167044' }]}>
                            {!card.projectedProfitRange || card.projectedProfit === null
                              ? tr('profitUnavailableShort')
                              : tr('scenarioRangeWithBase', {
                                base: formatCurrency(card.projectedProfit),
                                low: formatCurrency(card.projectedProfitRange.low),
                                high: formatCurrency(card.projectedProfitRange.high),
                              })}
                          </Text>
                        </View>
                        <View style={styles.metric}>
                          <Text>{tr('scenarioObservedVelocity')}</Text>
                          <Text style={styles.metricValue}>{card.observedVelocity.toFixed(2)}</Text>
                        </View>
                        <View style={styles.metric}>
                          <Text>{tr('scenarioProjectedVelocity')}</Text>
                          <Text style={styles.metricValue}>
                            {tr('scenarioRangeWithBase', {
                              base: card.projectedVelocity.toFixed(2),
                              low: card.projectedVelocityRange.low.toFixed(2),
                              high: card.projectedVelocityRange.high.toFixed(2),
                            })}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.note}>
                        {tr('scenarioObservedSalesEvidence', {
                          units: card.observedQuantitySold.toFixed(1),
                          count: card.observedSaleCount,
                        })}
                      </Text>
                      <Text style={styles.note}>
                        {tr('scenarioHistoryEvidence', {
                          count: card.priceEvidenceCount,
                          model: card.priceResponseEstimated ? tr('scenarioObservedResponse') : tr('scenarioVelocityOnly'),
                        })}
                      </Text>
                      {!card.priceResponseEstimated && (
                        <Text style={styles.note}>{tr('scenarioSensitivityAssumptions')}</Text>
                      )}
                      <Text style={styles.note}>
                        {card.observedSaleCount > 0
                          ? tr('scenarioMoreSalesHint')
                          : tr('scenarioNoSalesInPeriodHint')}
                      </Text>
                    </View>
                  ))}
                  <View style={[styles.metric, { marginTop: 12 }]}>
                    <Text>{tr('scenarioPortfolioProjection')}</Text>
                    <Text style={[styles.metricValue, { color: !scenarioPortfolio.projectedProfitRange
                      ? '#667085'
                      : scenarioPortfolio.projectedProfitRange.low < 0 ? '#b42318' : '#167044' }]}>
                      {!scenarioPortfolio.projectedProfitRange || scenarioPortfolio.projectedProfit === null
                        ? tr('profitUnavailableShort')
                        : tr('scenarioRangeWithBase', {
                          base: formatCurrency(scenarioPortfolio.projectedProfit),
                          low: formatCurrency(scenarioPortfolio.projectedProfitRange.low),
                          high: formatCurrency(scenarioPortfolio.projectedProfitRange.high),
                        })}
                    </Text>
                    <Text style={styles.note}>
                      {tr('scenarioPortfolioSales', {
                        units: tr('scenarioRangeWithBase', {
                          base: scenarioPortfolio.expectedSold.toFixed(1),
                          low: scenarioPortfolio.expectedSoldRange.low.toFixed(1),
                          high: scenarioPortfolio.expectedSoldRange.high.toFixed(1),
                        }),
                        revenue: tr('scenarioRangeWithBase', {
                          base: formatCurrency(scenarioPortfolio.expectedRevenue),
                          low: formatCurrency(scenarioPortfolio.expectedRevenueRange.low),
                          high: formatCurrency(scenarioPortfolio.expectedRevenueRange.high),
                        }),
                      })}
                    </Text>
                  </View>
                  <Text style={[styles.note, { marginTop: 8 }]}>{tr('scenarioAutoReset')}</Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityHint={tr('scenarioRecommendHint')}
                    disabled={recommendingPrices}
                    accessibilityState={{ busy: recommendingPrices, disabled: recommendingPrices }}
                    style={[styles.button, { backgroundColor: recommendingPrices ? '#aab8c2' : '#1678b9' }]}
                    onPress={() => void recommendScenarioPrices()}
                  >
                    {recommendingPrices
                      ? <ActivityIndicator size="small" color="#ffffff" />
                      : <Text style={styles.buttonText}>{tr('scenarioRecommendPrices')}</Text>}
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={recommendingPrices || !Object.keys(scenarioPrices).length}
                    accessibilityState={{ disabled: recommendingPrices || !Object.keys(scenarioPrices).length }}
                    style={[styles.button, { backgroundColor: recommendingPrices ? '#aab8c2' : '#704d00' }]}
                    onPress={resetScenarioPrices}
                  >
                    <Text style={styles.buttonText}>{tr('scenarioRevertPrices')}</Text>
                  </TouchableOpacity>
                  {latestRecommendation?.decision === 'PENDING' && (
                    <View style={{ marginTop: 14 }}>
                      <Text style={styles.panelTitle}>{tr('pendingRecommendation')}</Text>
                      <Text style={styles.note}>
                        {tr('recommendedPriceConfidence', {
                          price: formatCurrency(Number(latestRecommendation.recommendedPrice) || 0),
                          confidence: Number(latestRecommendation.confidenceScore) || 0,
                        })}
                      </Text>
                      <TouchableOpacity
                        accessibilityState={{ busy: decidingRecommendation, disabled: decidingRecommendation }}
                        disabled={decidingRecommendation}
                        style={[styles.button, { backgroundColor: decidingRecommendation ? '#aab8c2' : '#1678b9' }]}
                        onPress={() => void decideRecommendation('APPROVED')}
                      >
                        {decidingRecommendation
                          ? <ActivityIndicator size="small" color="#ffffff" />
                          : <Text style={styles.buttonText}>{tr('approveRecommendation')}</Text>}
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityState={{ busy: decidingRecommendation, disabled: decidingRecommendation }}
                        disabled={decidingRecommendation}
                        style={[styles.button, { backgroundColor: decidingRecommendation ? '#aab8c2' : '#b42318' }]}
                        onPress={() => void decideRecommendation('REJECTED')}
                      >
                        {decidingRecommendation
                          ? <ActivityIndicator size="small" color="#ffffff" />
                          : <Text style={styles.buttonText}>{tr('rejectRecommendation')}</Text>}
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
                <View style={styles.panel}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityHint={tr('saleFormHint')}
                    accessibilityState={{ expanded: manualSaleFormOpen }}
                    style={[styles.button, { backgroundColor: '#1678b9', marginTop: 0 }]}
                    onPress={toggleManualSaleForm}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={styles.buttonText}>{t.recordSale}</Text>
                      <Ionicons name={manualSaleFormOpen ? 'chevron-up' : 'chevron-down'} size={18} color="#ffffff" />
                    </View>
                  </TouchableOpacity>
                  {manualSaleFormOpen && (
                    <View style={{ marginTop: 10 }}>
                      <Text style={[styles.note, { marginBottom: 8 }]}>{tr('saleFormHint')}</Text>
                      <Text style={styles.label}>{tr('item')}</Text>
                      {session.batches.map(batch => (
                        <TouchableOpacity
                          key={batch.adId}
                          style={[styles.chip, manualAdId === batch.adId ? styles.chipActive : null]}
                          onPress={() => setManualAdId(batch.adId)}
                        >
                          <Text style={[styles.chipText, manualAdId === batch.adId ? styles.chipTextActive : null]}>{batch.name}</Text>
                        </TouchableOpacity>
                      ))}
                      <Text style={styles.label}>{tr('saleQuantity')}</Text>
                      <TextInput style={styles.input} keyboardType="numeric" value={manualQuantity} onChangeText={setManualQuantity} placeholder="1" placeholderTextColor="#444" accessibilityHint={tr('guideQuantityHint')} />
                      <Text style={styles.label}>{tr('actualSalePrice')}</Text>
                      <TextInput style={styles.input} keyboardType="numeric" value={manualPrice} onChangeText={setManualPrice} placeholder={tr('enterPriceReceived')} placeholderTextColor="#444" accessibilityHint={tr('guideMoneyHint', { currency: inputCurrency })} />
                      <Text style={styles.note}>{tr('guideMoneyHint', { currency: inputCurrency })}</Text>
                      <TouchableOpacity accessibilityRole="button" accessibilityHint={tr('saleFormHint')} accessibilityState={{ busy: saving, disabled: saving }} disabled={saving} style={[styles.button, { backgroundColor: saving ? '#aab8c2' : '#1678b9' }]} onPress={() => void recordManualSale()}>
                        {saving
                          ? <ActivityIndicator size="small" color="#ffffff" />
                          : <Text style={styles.buttonText}>{tr('recordSaleAnalytics')}</Text>}
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
