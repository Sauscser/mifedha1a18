import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { useTranslation } from 'react-i18next';
import { generateClient } from 'aws-amplify/api';
import { fetchUserAttributes, getCurrentUser } from 'aws-amplify/auth';
import { Observable } from 'zen-observable-ts';
import { convertForeignToChf, countryToCurrency, formatAmountSync } from '../../../src/utils/exchange';
import { nationalityToCode } from '../../../src/utils/nationalityToCode';
import { saveBusinessPerformanceEntry } from '../../../src/utils/businessPerformance';
import {
  biznasByCreatorEmail,
  listBiznas,
  listSokoAds,
  listBusinessPerformanceRecords,
  listIntelliSokoSessions,
  listIntelliSokoBatches,
  listIntelliSokoSaleEvents,
  listIntelliSokoOfflineQueues,
  listIntelliSokoRecommendations,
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
  updateIntelliSokoSession,
  createIntelliSokoBatch,
  updateIntelliSokoBatch,
  createIntelliSokoSaleEvent,
  createIntelliSokoRecommendation,
  updateIntelliSokoRecommendation,
  createIntelliSokoScenarioRun,
  createIntelliSokoBatchOutcome,
  createIntelliSokoSellerMemory,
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
      performanceReadFee
      performanceDownloadFee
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
  adId: string;
  name: string;
  itemCode?: string;
  category?: string;
  quantityAcquired: number;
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
};

const isRecordForBatch = (record: AnalyticsRecord, batch: Batch) => {
  const sourceReference = record.sourceReference?.trim() || '';
  if (record.source === 'NISENTI' && sourceReference.includes(':')) {
    return sourceReference.startsWith(`${batch.adId}:`);
  }
  if (record.source === 'INTELLISOKO_MANUAL' && sourceReference.startsWith('intellisoko-')) {
    return sourceReference.startsWith(`intellisoko-${batch.adId}-`)
      || sourceReference.startsWith(`intellisoko-offline-${batch.adId}-`);
  }

  const recordItemName = record.itemName?.trim().toLowerCase();
  if (recordItemName) return recordItemName === batch.name.trim().toLowerCase();
  if (batch.itemCode && record.description?.toLowerCase().includes(batch.itemCode.trim().toLowerCase())) return true;
  return Boolean(batch.category && record.category?.trim().toLowerCase() === batch.category.trim().toLowerCase());
};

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

const parseDateInput = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day)
    && month >= 1 && month <= 12 && day >= 1 && day <= 31
    && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : new Date();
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
  const [scenarioRunning, setScenarioRunning] = useState(false);
  const scenarioRunningRef = useRef(false);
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
  const [periodStart, setPeriodStart] = useState(formatDateInput(new Date()));
  const [periodEnd, setPeriodEnd] = useState(formatDateInput(new Date(Date.now() + 86400000)));
  const [datePickerTarget, setDatePickerTarget] = useState<'start' | 'end' | null>(null);
  const [goal, setGoal] = useState<Session['goal']>('balanced');
  const [manualAdId, setManualAdId] = useState('');
  const [manualQuantity, setManualQuantity] = useState('1');
  const [manualPrice, setManualPrice] = useState('');
  const [scenarioAdId, setScenarioAdId] = useState('');
  const [scenarioPrice, setScenarioPrice] = useState('');
  const [scenarioHours, setScenarioHours] = useState('3');
  const [latestRecommendation, setLatestRecommendation] = useState<any>(null);
  const [guidedStep, setGuidedStep] = useState<GuidedSetupStep | null>(null);
  const [guidedBatchId, setGuidedBatchId] = useState('');
  const [guidedInput, setGuidedInput] = useState('');
  const [guidedError, setGuidedError] = useState(false);
  const pendingAdAdds = useRef(new Set<string>());

  const storageKey = useMemo(() => selectedBusiness
    ? `intelliSoko:session:${selectedBusiness.BusKntct}`
    : 'intelliSoko:session', [selectedBusiness]);

  const countryCode = nationality ? nationalityToCode(nationality) : undefined;
  const currencyCode = countryCode ? countryToCurrency[countryCode] : undefined;
  const conversionRate = getCurrencyRate(nationality, ratesMap);
  const inputCurrency = nationality && conversionRate ? currencyCode || 'CHF' : 'CHF';
  const formatCurrency = (amount: number) => formatAmountSync(amount, nationality || undefined, ratesMap);
  const convertAmountToBase = (amount: number) => (
    amount === 0 || !nationality ? Promise.resolve(amount) : convertForeignToChf(amount, nationality)
  );
  const showCurrencyConversionError = (error: unknown) => {
    console.error('Failed to convert intelliSoko amount to the base currency:', error);
    Alert.alert(tr('title'), tr('currencyConversionFailed'));
  };
  const getScenarioFeeQuote = async () => {
    const result: any = await client.graphql({
      query: INTELLISOKO_FEE_COMPANY_QUERY,
      variables: { AdminId: '' },
    });
    const company = result?.data?.getCompany;
    const readFee = company?.performanceReadFee;
    const downloadFee = company?.performanceDownloadFee;
    if (
      !company?.AdminId
      || typeof readFee !== 'number'
      || !Number.isFinite(readFee)
      || readFee < 0
      || typeof downloadFee !== 'number'
      || !Number.isFinite(downloadFee)
      || downloadFee < 0
    ) {
      throw new Error('SCENARIO_FEE_SETTINGS_UNAVAILABLE');
    }
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return {
      amountChf: Number((readFee / daysInMonth).toFixed(2)),
      readFee,
      downloadFee,
      feeDate: formatDateInput(now),
    };
  };
  const requestScenarioFeeConfirmation = (message: string) => new Promise<boolean>(resolve => {
    Alert.alert(
      tr('scenarioFeeTitle'),
      message,
      [
        { text: tr('cancel'), style: 'cancel', onPress: () => resolve(false) },
        { text: tr('guideContinue'), onPress: () => resolve(true) },
      ],
      { cancelable: false },
    );
  });
  const chargeScenarioFee = async (quote: Awaited<ReturnType<typeof getScenarioFeeQuote>>) => {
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
      throw new Error('SCENARIO_FEE_ACCOUNT_UNAVAILABLE');
    }

    let payer: 'business' | 'personal' = 'business';
    let personalAccount: any = null;
    let personalBalance = 0;
    if (businessBalance < quote.amountChf) {
      const personalResult: any = await client.graphql({
        query: INTELLISOKO_FEE_PERSONAL_QUERY,
        variables: { awsemail: signedInEmail },
      });
      personalAccount = personalResult?.data?.getSMAccount;
      personalBalance = Number(personalAccount?.balance);
      if (!personalAccount?.awsemail || !Number.isFinite(personalBalance) || personalBalance < quote.amountChf) {
        throw new Error('SCENARIO_FEE_INSUFFICIENT');
      }
      const amountDisplay = formatCurrency(quote.amountChf);
      const fallbackConfirmed = await requestScenarioFeeConfirmation(
        tr('scenarioPersonalFeeConfirmation', { amount: amountDisplay }),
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
      || company.performanceReadFee !== quote.readFee
      || company.performanceDownloadFee !== quote.downloadFee
      || formatDateInput(new Date()) !== quote.feeDate
    ) {
      throw new Error('SCENARIO_FEE_CHANGED');
    }
    const companyEarningBal = Number(company.companyEarningBal);
    const companyEarning = Number(company.companyEarning);
    if (!Number.isFinite(companyEarningBal) || !Number.isFinite(companyEarning)) {
      throw new Error('SCENARIO_FEE_ACCOUNT_UNAVAILABLE');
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
        throw new Error('SCENARIO_FEE_DEBIT_FAILED');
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
        throw new Error('SCENARIO_FEE_DEBIT_FAILED');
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
        throw new Error('SCENARIO_FEE_CREDIT_FAILED');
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
            throw new Error('SCENARIO_FEE_REFUND_FAILED');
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
            throw new Error('SCENARIO_FEE_REFUND_FAILED');
          }
        }
      } catch (refundError) {
        console.error('intelliSoko fee credit failed and payer refund was not confirmed:', { error, refundError });
        throw new Error('SCENARIO_FEE_REFUND_FAILED');
      }
      console.error('intelliSoko fee credit failed; payer debit was reversed:', error);
      throw new Error('SCENARIO_FEE_CREDIT_FAILED');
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

        loadStage = 'loading active intelliSoko session';
        let restored: Session | null = null;
        const sessionResult: any = await client.graphql({
          query: listIntelliSokoSessions,
          variables: {
            filter: {
              businessAccount: { eq: selectedBusiness.BusKntct },
              status: { eq: 'ACTIVE' },
            },
            limit: 1,
          },
        });
        const cloudSession = sessionResult?.data?.listIntelliSokoSessions?.items?.[0];

        if (cloudSession?.id) {
          loadStage = 'loading session recommendations';
          const recommendationResult: any = await client.graphql({
            query: listIntelliSokoRecommendations,
            variables: { filter: { sessionId: { eq: cloudSession.id } }, limit: 20 },
          });
          const recommendations = recommendationResult?.data?.listIntelliSokoRecommendations?.items || [];
          setLatestRecommendation(recommendations
            .filter((recommendation: any) => recommendation?.decision === 'PENDING')
            .sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)))[0] || null);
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
          restored = {
            cloudId: cloudSession.id,
            businessAccount: cloudSession.businessAccount,
            businessName: cloudSession.businessName,
            periodStart: typeof cloudSession.periodStart === 'string'
              ? cloudSession.periodStart.slice(0, 10)
              : new Date().toISOString().slice(0, 10),
            periodEnd: typeof cloudSession.periodEnd === 'string'
              ? cloudSession.periodEnd.slice(0, 10)
              : new Date().toISOString().slice(0, 10),
            goal: ['PROFIT', 'WASTE', 'CASH', 'BALANCED'].includes(String(cloudSession.goal).toUpperCase())
              ? String(cloudSession.goal).toLowerCase() as Session['goal']
              : 'balanced',
            organizationId: cloudSession.organizationId || undefined,
            sharedCost: Number(cloudSession.sharedCost) || 0,
            sharedCostAllocation: (cloudSession.sharedCostAllocationMethod || 'equal') as Session['sharedCostAllocation'],
            batches: (batchResult?.data?.listIntelliSokoBatches?.items || [])
              .filter((batch: any) => batch && typeof batch.adId === 'string' && batch.adId.length > 0)
              .map((batch: any) => ({
              cloudId: batch.id,
              adId: batch.adId,
              name: String(batch.name || 'Item'),
              itemCode: batch.itemCode || undefined,
              category: batch.category || undefined,
              quantityAcquired: Number(batch.quantityAcquired) || 0,
              unitCost: Number(batch.unitCost) || 0,
              transportCost: Number(batch.transportCost) || 0,
              marketFees: Number(batch.marketFees) || 0,
              minimumPrice: Number(batch.minimumPrice) || 0,
              currentPrice: Number(batch.currentPrice) || 0,
              })),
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
                periodStart: typeof cachedSession.periodStart === 'string'
                  ? cachedSession.periodStart
                  : new Date().toISOString().slice(0, 10),
                periodEnd: typeof cachedSession.periodEnd === 'string'
                  ? cachedSession.periodEnd
                  : new Date().toISOString().slice(0, 10),
                goal: ['profit', 'waste', 'cash', 'balanced'].includes(String(cachedSession.goal))
                  ? cachedSession.goal as Session['goal']
                  : 'balanced',
                sharedCost: Number(cachedSession.sharedCost) || 0,
                sharedCostAllocation: ['quantity', 'revenue', 'equal'].includes(String(cachedSession.sharedCostAllocation))
                  ? cachedSession.sharedCostAllocation as Session['sharedCostAllocation']
                  : 'equal',
                batches: Array.isArray(cachedSession.batches)
                  ? cachedSession.batches.filter(batch => batch && typeof batch.adId === 'string').map(batch => ({
                    ...batch,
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

            const periodStartTime = new Date(`${restored.periodStart}T00:00:00`).getTime();
            const periodEndTime = new Date(`${restored.periodEnd}T23:59:59`).getTime();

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
        } else {
          setSession(null);
        }
      } catch (error) {
        console.error(`Failed to load intelliSoko business data while ${loadStage}:`, error);
        Alert.alert(tr('title'), tr('loadBusinessDataFailed'));
      } finally {
        setLoading(false);
      }
    };
    void loadBusiness();
  }, [selectedBusiness]);

  useEffect(() => {
    const businessAccount = selectedBusiness?.BusKntct;
    if (!ownerSub || !businessAccount) return;

    const subscriptionVariables = {
      ownerSub,
      filter: { businessAccount: { eq: businessAccount } },
    };
    const upsertRecord = (record: AnalyticsRecord | null | undefined) => {
      if (
        !record?.id
        || record.ownerSub !== ownerSub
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
        || record.ownerSub !== ownerSub
        || record.businessAccount !== businessAccount
      ) return;
      setAnalytics(previous => previous.filter(existing => existing.id !== record.id));
    };

    const subscriptions = [
      (client.graphql({
        query: onCreateBusinessPerformanceRecord,
        variables: subscriptionVariables,
      }) as unknown as Observable<any>).subscribe({
        next: ({ value }: any) => upsertRecord(value?.data?.onCreateBusinessPerformanceRecord),
        error: error => console.error('IntelliSoko sales-create subscription failed:', error),
      }),
      (client.graphql({
        query: onUpdateBusinessPerformanceRecord,
        variables: subscriptionVariables,
      }) as unknown as Observable<any>).subscribe({
        next: ({ value }: any) => upsertRecord(value?.data?.onUpdateBusinessPerformanceRecord),
        error: error => console.error('IntelliSoko sales-update subscription failed:', error),
      }),
      (client.graphql({
        query: onDeleteBusinessPerformanceRecord,
        variables: subscriptionVariables,
      }) as unknown as Observable<any>).subscribe({
        next: ({ value }: any) => removeRecord(value?.data?.onDeleteBusinessPerformanceRecord),
        error: error => console.error('IntelliSoko sales-delete subscription failed:', error),
      }),
    ];

    return () => subscriptions.forEach(subscription => subscription.unsubscribe());
  }, [ownerSub, selectedBusiness?.BusKntct]);

  const saveSession = async (input: Session) => {
    const next = {
      ...input,
      batches: Array.from(new Map(input.batches.map(batch => [batch.adId, batch])).values()),
    };
    setSession(next);
    await AsyncStorage.setItem(`intelliSoko:session:${next.businessAccount}`, JSON.stringify(next));

    if (!ownerSub) return;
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
              periodStart: `${next.periodStart}T00:00:00.000Z`,
              periodEnd: `${next.periodEnd}T23:59:59.000Z`,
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
              periodStart: `${next.periodStart}T00:00:00.000Z`,
              periodEnd: `${next.periodEnd}T23:59:59.000Z`,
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

      if (!cloudSessionId) return;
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
    } catch (error) {
      console.error('Failed to persist intelliSoko session:', error);
    }
  };

  const addAdToSession = async (ad: SokoAd) => {
    if (!selectedBusiness) return;
    const existing = session?.batches.find(batch => batch.adId === ad.id);
    if (existing || pendingAdAdds.current.has(ad.id)) {
      if (!existing) return;
      Alert.alert(tr('title'), tr('itemAlreadyInSession'));
      return;
    }
    pendingAdAdds.current.add(ad.id);
    const batch: Batch = {
      adId: ad.id,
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
    };
    try {
      await saveSession({ ...next, periodStart, periodEnd, goal, batches: [...next.batches, batch] });
    } finally {
      pendingAdAdds.current.delete(ad.id);
    }
  };

  const updateBatch = async (adId: string, patch: Partial<Batch>) => {
    if (!session) return;
    await saveSession({
      ...session,
      batches: session.batches.map(batch => batch.adId === adId ? { ...batch, ...patch } : batch),
    });
  };

  const removeBatch = async (adId: string) => {
    if (!session) return;
    await saveSession({ ...session, batches: session.batches.filter(batch => batch.adId !== adId) });
  };

  const analyticsForBatch = (batch: Batch) => uniqueAnalyticsRecords(analytics.filter(record =>
    record.recordType === 'REVENUE'
    && isRecordForBatch(record, batch)
    && new Date(record.occurredAt).getTime() >= new Date(`${periodStart}T00:00:00`).getTime()
    && new Date(record.occurredAt).getTime() <= new Date(`${periodEnd}T23:59:59`).getTime()
  ));

  const batchMetrics = (batch: Batch) => {
    const records = analyticsForBatch(batch);
    const quantitySold = records.reduce((sum, record) => sum + (Number(record.quantity) || 0), 0);
    const revenueKes = records.reduce((sum, record) => sum + (Number(record.amountKes) || 0), 0);
    const remaining = Math.max(0, batch.quantityAcquired - quantitySold);
    const elapsedHours = Math.max(0.25, (Date.now() - new Date(`${periodStart}T00:00:00`).getTime()) / 3600000);
    const velocity = quantitySold / elapsedHours;
    const deadline = new Date(`${periodEnd}T23:59:59`).getTime();
    const remainingHours = Math.max(0.25, (deadline - Date.now()) / 3600000);
    const requiredVelocity = remaining / remainingHours;
    const finishHours = velocity > 0 ? remaining / velocity : null;
    const totalCost = batch.quantityAcquired * batch.unitCost + batch.transportCost + batch.marketFees;
    const realizedCost = quantitySold * batch.unitCost;
    const profit = revenueKes - realizedCost;
    return { records, quantitySold, revenueKes, remaining, velocity, requiredVelocity, finishHours, totalCost, profit };
  };

  const recordManualSale = async () => {
    if (!selectedBusiness || !ownerSub) return;
    const batch = session?.batches.find(item => item.adId === manualAdId);
    const quantity = numberValue(manualQuantity);
    const price = numberValue(manualPrice);
    if (!batch || quantity <= 0 || price <= 0) {
      Alert.alert(tr('title'), tr('validSaleInput'));
      return;
    }

    let unitPriceBase: number;
    try {
      unitPriceBase = await convertAmountToBase(price);
    } catch (error) {
      showCurrencyConversionError(error);
      return;
    }

    try {
      setSaving(true);
      const saleReference = `intellisoko-${batch.adId}-${Date.now()}`;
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
        const periodStartTime = new Date(`${periodStart}T00:00:00`).getTime();
        const periodEndTime = new Date(`${periodEnd}T23:59:59`).getTime();
        const quantitySold = refreshedAnalytics
          .filter(record =>
            record.recordType === 'REVENUE'
            && record.itemName?.trim().toLowerCase() === batch.name.trim().toLowerCase()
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
        const offlineReference = `intellisoko-offline-${batch.adId}-${Date.now()}`;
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
    }
  };

  const showScenarioFeeError = (error: unknown) => {
    const code = error instanceof Error ? error.message : '';
    const translationKey = code === 'SCENARIO_FEE_SETTINGS_UNAVAILABLE'
      ? 'scenarioFeeUnavailable'
      : code === 'SCENARIO_FEE_CHANGED'
        ? 'scenarioFeeChanged'
        : code === 'SCENARIO_FEE_INSUFFICIENT'
          ? 'scenarioFeeInsufficient'
          : code === 'SCENARIO_FEE_REFUND_FAILED'
            ? 'scenarioFeeRefundFailed'
            : code === 'SCENARIO_FEE_CURRENCY_UNAVAILABLE'
              ? 'scenarioFeeCurrencyUnavailable'
              : 'scenarioFeeFailed';
    console.error('Failed to process intelliSoko scenario fee:', error);
    Alert.alert(tr('title'), tr(translationKey));
  };

  const runScenario = async () => {
    if (scenarioRunningRef.current) return;
    const batch = session?.batches.find(item => item.adId === scenarioAdId);
    const enteredPrice = numberValue(scenarioPrice);
    const hours = numberValue(scenarioHours);
    if (!batch || !selectedBusiness || !signedInEmail || enteredPrice <= 0 || hours <= 0) {
      Alert.alert(tr('title'), tr('validScenarioInput'));
      return;
    }
    scenarioRunningRef.current = true;
    setScenarioRunning(true);
    try {
      let price: number;
      try {
        price = await convertAmountToBase(enteredPrice);
      } catch (error) {
        showCurrencyConversionError(error);
        return;
      }

      const metrics = batchMetrics(batch);
      const priceFactor = batch.currentPrice > 0 ? price / batch.currentPrice : 1;
      const demandFactor = priceFactor < 1 ? 1 + (1 - priceFactor) * 1.8 : Math.max(0.35, 1 - (priceFactor - 1));
      const projectedSold = Math.min(metrics.remaining, Math.round(metrics.velocity * demandFactor * hours));
      const unitCostKes = batch.unitCost;
      const projectedRevenue = projectedSold * price;
      const projectedProfit = projectedRevenue - projectedSold * unitCostKes;
      const remaining = Math.max(0, metrics.remaining - projectedSold);
      const confidence = metrics.records.length >= 10 ? 72 : metrics.records.length >= 3 ? 58 : 42;

      const feeQuote = await getScenarioFeeQuote();
      if (nationality && !hasValidDisplayCurrencyRate(nationality, ratesMap)) {
        throw new Error('SCENARIO_FEE_CURRENCY_UNAVAILABLE');
      }
      const feeDisplay = formatCurrency(feeQuote.amountChf);
      const confirmed = await requestScenarioFeeConfirmation(tr('scenarioFeeConfirmation', {
        amount: feeDisplay,
        business: selectedBusiness.busName || selectedBusiness.BusKntct,
      }));
      if (!confirmed || !await chargeScenarioFee(feeQuote)) return;

      let scenarioPersistenceFailed = !session?.cloudId;
      if (session?.cloudId) {
        try {
          await client.graphql({
            query: createIntelliSokoScenarioRun,
            variables: {
              input: {
                ownerSub,
                sessionId: session.cloudId,
                batchId: batch.cloudId,
                portfolioScope: false,
                scenarioName: `${batch.name} at ${price}`,
                scenarioInput: JSON.stringify({
                  adId: batch.adId,
                  price,
                  hours,
                  goal,
                }),
                baselineOutcome: JSON.stringify({ unitsRemaining: metrics.remaining, currentVelocity: metrics.velocity }),
                proposedOutcome: JSON.stringify({ projectedSold, projectedRevenue, projectedProfit, remaining }),
                medianOutcome: JSON.stringify({ projectedSold, projectedRevenue, projectedProfit, remaining }),
                minimumOutcome: JSON.stringify({ projectedSold: Math.round(projectedSold * 0.7), projectedRevenue: projectedRevenue * 0.7, projectedProfit: projectedProfit * 0.7, remaining }),
                maximumOutcome: JSON.stringify({ projectedSold: Math.min(metrics.remaining, Math.round(projectedSold * 1.25)), projectedRevenue: projectedRevenue * 1.25, projectedProfit: projectedProfit * 1.25, remaining }),
                confidenceScore: confidence,
                assumptions: JSON.stringify({ demandFactor, source: 'DIRECTIONAL_MVP' }),
                missingEvidence: confidence < 58 ? ['INSufficient historical sales'] : [],
                reasonCodes: [demandFactor > 1 ? 'PRICE_REDUCTION_MAY_INCREASE_VELOCITY' : 'PRICE_CHANGE_MAY_REDUCE_DEMAND'],
                plainLanguageSummary: `${batch.name}: roughly ${projectedSold} units sold in ${hours} hours with ${confidence}% confidence.`,
                modelVersion: 'intellisoko-mvp-1',
                saved: false,
                charged: true,
              },
            },
          });

          await client.graphql({
            query: createIntelliSokoRecommendation,
            variables: {
              input: {
                ownerSub,
                sessionId: session.cloudId,
                batchId: batch.cloudId,
                adId: batch.adId,
                businessAccount: selectedBusiness.BusKntct,
                goal: goal.toUpperCase(),
                recommendationType: 'SCENARIO_PRICE',
                currentPrice: batch.currentPrice,
                recommendedPrice: price,
                expectedUnitsSold: projectedSold,
                expectedUnitsRemaining: remaining,
                expectedRevenue: projectedRevenue,
                expectedProfit: projectedProfit,
                worstCaseProfit: projectedProfit * 0.7,
                expectedWaste: remaining,
                sellThroughProbability: metrics.remaining > 0 ? projectedSold / metrics.remaining : 1,
                confidenceScore: confidence,
                reasonCodes: [demandFactor > 1 ? 'PRICE_REDUCTION_MAY_INCREASE_VELOCITY' : 'PRICE_CHANGE_MAY_REDUCE_DEMAND'],
                explanation: 'Directional scenario based on observed NiSenti sales velocity and the proposed price change.',
                assumptions: JSON.stringify({ demandFactor, source: 'DIRECTIONAL_MVP' }),
                modelVersion: 'intellisoko-mvp-1',
                decision: 'PENDING',
              },
            },
          });
        } catch (error) {
          console.error('Failed to persist charged intelliSoko scenario:', error);
          scenarioPersistenceFailed = true;
        }
      }

      Alert.alert(
        tr('scenarioResultTitle'),
        [
          tr('scenarioEstimate', { item: batch.name, sold: projectedSold, hours }),
          tr('projectedRevenue', { amount: formatCurrency(projectedRevenue) }),
          tr('projectedProfit', { amount: formatCurrency(projectedProfit) }),
          tr('estimatedRemaining', { units: remaining }),
          tr('confidence', { confidence }),
          tr('directionalCaveat'),
          ...(scenarioPersistenceFailed ? [tr('scenarioPersistenceFailed')] : []),
        ].join('\n'),
      );
    } catch (error) {
      showScenarioFeeError(error);
    } finally {
      scenarioRunningRef.current = false;
      setScenarioRunning(false);
    }
  };

  const decideRecommendation = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!latestRecommendation?.id) return;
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
        const approvedPriceChf = Number(latestRecommendation.recommendedPrice) || 0;
        await client.graphql({
          query: updateSokoAd,
          variables: {
            input: {
              id: latestRecommendation.adId,
              sokoprice: approvedPriceChf,
            },
          },
        });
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
    }
  };

  const closeBatch = async (batch: Batch) => {
    if (!session?.cloudId || !batch.cloudId || !ownerSub) return;
    const metrics = batchMetrics(batch);
    Alert.alert(
      tr('closeBatchTitle'),
      tr('closeBatchConfirm', { item: batch.name }),
      [
        { text: tr('cancel'), style: 'cancel' },
        {
          text: tr('close'), style: 'destructive',
          onPress: async () => {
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
            }
          },
        },
      ],
    );
  };

  const portfolio = useMemo(() => {
    if (!session) return { remaining: 0, revenue: 0, profit: 0, sold: 0, cost: 0 };
    return session.batches.reduce((sum, batch) => {
      const metrics = batchMetrics(batch);
      return {
        remaining: sum.remaining + metrics.remaining,
        revenue: sum.revenue + metrics.revenueKes,
        profit: sum.profit + metrics.profit,
        sold: sum.sold + metrics.quantitySold,
        cost: sum.cost + metrics.totalCost,
      };
    }, { remaining: 0, revenue: 0, profit: 0, sold: 0, cost: 0 });
  }, [session, analytics, periodStart, periodEnd]);

  const startGuidedSetup = () => {
    setDatePickerTarget(null);
    setGuidedStep('business');
    setGuidedBatchId('');
    setGuidedInput('');
    setGuidedError(false);
  };

  const selectGuidedProduct = async (ad: SokoAd) => {
    const existingBatch = session?.batches.find(batch => batch.adId === ad.id);
    if (!existingBatch) await addAdToSession(ad);
    setGuidedBatchId(ad.id);
    setGuidedInput(String(existingBatch?.quantityAcquired || ''));
    setGuidedError(false);
    setGuidedStep('quantity');
  };

  const submitGuidedValue = async () => {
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
    await updateBatch(guidedBatchId, { [batchField]: storedValue });
    setGuidedError(false);

    const currentIndex = GUIDED_SETUP_STEPS.indexOf(guidedStep);
    const nextStep = GUIDED_SETUP_STEPS[currentIndex + 1];
    setGuidedStep(nextStep || 'complete');
    setGuidedInput('');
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
  const guidedHint = guidedStep === 'periodStart' || guidedStep === 'periodEnd'
    ? tr('guideDateHint')
    : guidedStep === 'quantity'
      ? tr('guideQuantityHint')
      : guidedStep === 'sharedCost' || guidedStep === 'unitCost' || guidedStep === 'transportCost'
        || guidedStep === 'marketFees' || guidedStep === 'minimumPrice'
        ? tr('guideMoneyHint', { currency: inputCurrency })
        : tr('guideSelectHint');
  const guidedStepNumber = guidedStep ? GUIDED_SETUP_STEPS.indexOf(guidedStep) + 1 : 0;
  const commitCurrencyInput = async (value: string, onSave: (amount: number) => Promise<void>) => {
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
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={tr(guidedStep === 'periodStart' ? 'chooseStartDate' : 'chooseEndDate', { date: guidedStep === 'periodStart' ? periodStart : periodEnd })}
                      accessibilityHint={tr('guideDateHint')}
                      onPress={() => setDatePickerTarget(guidedStep === 'periodStart' ? 'start' : 'end')}
                      style={[styles.input, { justifyContent: 'center' }]}
                    >
                      <Text style={{ color: '#222', fontWeight: '700' }}>{guidedStep === 'periodStart' ? periodStart : periodEnd}</Text>
                    </TouchableOpacity>
                    {guidedError && <Text style={[styles.note, { color: '#b42318', marginTop: 8 }]}>{tr('guideInvalidPeriod')}</Text>}
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityHint={tr('guideContinueHint')}
                      style={[styles.button, { backgroundColor: '#1678b9' }]}
                      onPress={() => {
                        setGuidedError(false);
                        if (guidedStep === 'periodStart') {
                          setGuidedStep('periodEnd');
                        } else if (parseDateInput(periodEnd).getTime() < parseDateInput(periodStart).getTime()) {
                          setGuidedError(true);
                        } else {
                          setGuidedStep('sharedCost');
                        }
                      }}
                    >
                      <Text style={styles.buttonText}>{tr('guideContinue')}</Text>
                    </TouchableOpacity>
                    <Text style={styles.note}>{tr('guideContinueHint')}</Text>
                    {datePickerTarget && (
                      <DateTimePicker
                        value={parseDateInput(datePickerTarget === 'start' ? periodStart : periodEnd)}
                        mode="date"
                        onChange={(_, date) => {
                          if (date) {
                            const selectedDate = formatDateInput(date);
                            if (datePickerTarget === 'start') setPeriodStart(selectedDate);
                            else setPeriodEnd(selectedDate);
                          }
                          setDatePickerTarget(null);
                        }}
                      />
                    )}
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
                            style={[styles.chip, active ? styles.chipActive : null]}
                            onPress={() => void selectGuidedProduct(ad)}
                          >
                            <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>{ad.sokoname} - {formatCurrency(Number(ad.sokoprice) || 0)}</Text>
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
                      accessibilityHint={tr('guideContinueHint')}
                      style={[styles.button, { backgroundColor: '#1678b9' }]}
                      onPress={() => void submitGuidedValue()}
                    >
                      <Text style={styles.buttonText}>{tr('guideContinue')}</Text>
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
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={tr('chooseStartDate', { date: periodStart })}
                accessibilityHint={tr('guideDateHint')}
                onPress={() => setDatePickerTarget('start')}
                style={[styles.input, { justifyContent: 'center' }]}
              >
                <Text style={{ color: '#222', fontWeight: '700' }}>{periodStart}</Text>
              </TouchableOpacity>
              <Text style={styles.label}>{tr('endDate')}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={tr('chooseEndDate', { date: periodEnd })}
                accessibilityHint={tr('guideDateHint')}
                onPress={() => setDatePickerTarget('end')}
                style={[styles.input, { justifyContent: 'center' }]}
              >
                <Text style={{ color: '#222', fontWeight: '700' }}>{periodEnd}</Text>
              </TouchableOpacity>
              {datePickerTarget && (
                <DateTimePicker
                  value={parseDateInput(datePickerTarget === 'start' ? periodStart : periodEnd)}
                  mode="date"
                  onChange={(_, date) => {
                    if (date) {
                      const selectedDate = formatDateInput(date);
                      if (datePickerTarget === 'start') setPeriodStart(selectedDate);
                      else setPeriodEnd(selectedDate);
                    }
                    setDatePickerTarget(null);
                  }}
                />
              )}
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
                  accessibilityHint={tr('savePeriodHint')}
                  style={[styles.button, { backgroundColor: '#1678b9' }]}
                  onPress={() => void saveSession({ ...session, periodStart, periodEnd, goal, organizationId: selectedOrganizationId || undefined, sharedCost: numberValue(sharedCost), sharedCostAllocation })}
                >
                  <Text style={styles.buttonText}>{t.savePeriod}</Text>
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
                      style={[styles.chip, activeBatch ? styles.chipActive : null]}
                      onPress={() => void addAdToSession(ad)}
                    >
                      <Text style={[styles.chipText, activeBatch ? styles.chipTextActive : null]}>{ad.sokoname} - {formatCurrency(Number(ad.sokoprice) || 0)}</Text>
                    </TouchableOpacity>
                    {activeBatch && (
                      <View style={{ marginTop: 4 }}>
                        <Text style={styles.label}>{tr('startingStock')}</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="numeric"
                          value={String(activeBatch.quantityAcquired || '')}
                          placeholder="0"
                          placeholderTextColor="#444"
                          onChangeText={value => void updateBatch(activeBatch.adId, { quantityAcquired: numberValue(value) })}
                        />
                        <Text style={styles.note}>{tr('guideQuantityHint')}</Text>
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
                    <View style={styles.metric}><Text>{tr('nisentiRevenue')}</Text><Text style={styles.metricValue}>{formatCurrency(portfolio.revenue)}</Text></View>
                    <View style={styles.metric}><Text>{tr('portfolioProfit')}</Text><Text style={styles.metricValue}>{formatCurrency(portfolio.profit)}</Text></View>
                  </View>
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
                      </View>
                      <Text style={styles.note}>
                        {metrics.finishHours
                          ? `${tr('finishEstimate', { hours: metrics.finishHours.toFixed(1) })} `
                          : `${tr('salesNotStarted')} `}
                        {metrics.velocity < metrics.requiredVelocity ? tr('belowRequiredPace') : tr('atOrAboveRequiredPace')}
                      </Text>
                      <TouchableOpacity style={[styles.button, { backgroundColor: '#704d00' }]} onPress={() => void closeBatch(batch)}>
                        <Text style={styles.buttonText}>{t.closeBatch}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.button, { backgroundColor: '#b42318' }]} onPress={() => void removeBatch(batch.adId)}>
                        <Text style={styles.buttonText}>{tr('removeItem')}</Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}

                <View style={styles.panel}>
                  <Text style={styles.panelTitle}>{t.recordSale}</Text>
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
                  <TouchableOpacity accessibilityRole="button" accessibilityHint={tr('saleFormHint')} disabled={saving} style={[styles.button, { backgroundColor: saving ? '#aab8c2' : '#1678b9' }]} onPress={() => void recordManualSale()}>
                    <Text style={styles.buttonText}>{saving ? tr('recording') : tr('recordSaleAnalytics')}</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.panel}>
                  <Text style={styles.panelTitle}>{t.scenario}</Text>
                  <Text style={[styles.note, { marginBottom: 8 }]}>{tr('scenarioFormHint')}</Text>
                  <Text style={styles.label}>{tr('item')}</Text>
                  {session.batches.map(batch => (
                    <TouchableOpacity
                      key={batch.adId}
                      style={[styles.chip, scenarioAdId === batch.adId ? styles.chipActive : null]}
                      onPress={() => setScenarioAdId(batch.adId)}
                    >
                      <Text style={[styles.chipText, scenarioAdId === batch.adId ? styles.chipTextActive : null]}>{batch.name}</Text>
                    </TouchableOpacity>
                  ))}
                  <Text style={styles.label}>{tr('hypotheticalPrice')}</Text>
                  <TextInput style={styles.input} keyboardType="numeric" value={scenarioPrice} onChangeText={setScenarioPrice} placeholder={tr('enterPriceToTest')} placeholderTextColor="#444" accessibilityHint={tr('guideMoneyHint', { currency: inputCurrency })} />
                  <Text style={styles.note}>{tr('guideMoneyHint', { currency: inputCurrency })}</Text>
                  <Text style={styles.label}>{tr('nextHours')}</Text>
                  <TextInput style={styles.input} keyboardType="numeric" value={scenarioHours} onChangeText={setScenarioHours} placeholder="3" placeholderTextColor="#444" accessibilityHint={tr('scenarioFormHint')} />
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityHint={tr('scenarioFormHint')}
                    disabled={scenarioRunning}
                    style={[styles.button, { backgroundColor: scenarioRunning ? '#aab8c2' : '#704d00' }]}
                    onPress={runScenario}
                  >
                    <Text style={styles.buttonText}>{scenarioRunning ? tr('scenarioCharging') : t.runScenario}</Text>
                  </TouchableOpacity>
                  {latestRecommendation?.decision === 'PENDING' && (
                    <View style={{ marginTop: 10 }}>
                      <Text style={styles.panelTitle}>{tr('pendingRecommendation')}</Text>
                      <Text style={styles.note}>{tr('recommendedPriceConfidence', {
                        price: formatCurrency(Number(latestRecommendation.recommendedPrice) || 0),
                        confidence: Number(latestRecommendation.confidenceScore) || 0,
                      })}</Text>
                      <TouchableOpacity style={[styles.button, { backgroundColor: '#1678b9' }]} onPress={() => void decideRecommendation('APPROVED')}>
                        <Text style={styles.buttonText}>{tr('approveRecommendation')}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.button, { backgroundColor: '#b42318' }]} onPress={() => void decideRecommendation('REJECTED')}>
                        <Text style={styles.buttonText}>{tr('rejectRecommendation')}</Text>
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
