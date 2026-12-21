import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { generateClient } from 'aws-amplify/api';
import {
  createBusinessPerformanceTarget,
  deleteBusinessPerformanceTarget,
  updateBusinessPerformanceTarget,
} from '../../../src/graphql/mutations';
import {
  businessPerformanceTargetsByBusiness,
  businessPerformanceTargetsByOrganization,
} from '../../../src/graphql/queries';
import { useBusinessPerformanceTranslation } from './translation';
import CalendarPicker from './CalendarPicker';

const client = generateClient();
const DAY_MS = 24 * 60 * 60 * 1000;

type Method = 'HISTORICAL' | 'FIXED' | 'FORMULA';
type Metric = 'PROFIT' | 'REVENUE' | 'EXPENSES';
type Period = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export type BusinessPerformanceTarget = {
  id: string;
  businessAccount?: string | null;
  organizationId?: string | null;
  name: string;
  method: Method;
  metric: Metric;
  period: Period;
  amountKes?: number | null;
  baselineYear?: number | null;
  baselineStartDate?: string | null;
  baselineEndDate?: string | null;
  marginPercent?: number | null;
  startDate: string;
  endDate: string;
  createdByEmail: string;
};

type Target = BusinessPerformanceTarget;

type RecordRow = {
  businessAccount: string;
  recordType: string;
  amountKes: number;
  feesKes?: number | null;
  occurredAt: string;
};

type Business = {
  BusKntct: string;
  busName: string;
};

type Props = {
  business: Business;
  organizationId?: string;
  records: RecordRow[];
  fromDate: Date;
  toDate: Date;
  email: string;
  formatMoney: (amount: number) => string;
  onTargetsChange?: (targets: Target[]) => void;
  readOnly?: boolean;
};

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const localDateString = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const parseDateInput = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day
    ? null
    : date;
};

const normalizePeriod = (date: Date, period: Period) => {
  const normalized = startOfDay(date);
  if (period === 'WEEKLY') normalized.setDate(normalized.getDate() - normalized.getDay());
  if (period === 'MONTHLY') normalized.setDate(1);
  return normalized;
};

const dateForYear = (date: Date, year: number) => {
  const month = date.getMonth();
  const day = Math.min(date.getDate(), new Date(year, month + 1, 0).getDate());
  return new Date(year, month, day);
};

const getBaselineRange = (target: Target) => {
  const targetStart = parseDateInput(target.startDate);
  const targetEnd = parseDateInput(target.endDate);
  const start = target.baselineStartDate
    ? parseDateInput(target.baselineStartDate)
    : target.baselineYear != null && targetStart
      ? dateForYear(targetStart, target.baselineYear)
      : null;
  const end = target.baselineEndDate
    ? parseDateInput(target.baselineEndDate)
    : target.baselineYear != null && targetEnd
      ? dateForYear(targetEnd, target.baselineYear)
      : null;
  return start && end ? { start, end } : null;
};

const defaultBaselineDates = (startValue: string, endValue: string) => {
  const today = startOfDay(new Date());
  const targetStart = parseDateInput(startValue) || today;
  const targetEnd = parseDateInput(endValue) || targetStart;
  let start = dateForYear(targetStart, targetStart.getFullYear() - 1);
  let end = dateForYear(targetEnd, targetEnd.getFullYear() - 1);
  if (start > today) start = today;
  if (end > today) end = today;
  if (start > end) start = end;
  return { start: localDateString(start), end: localDateString(end) };
};

const periodEnd = (date: Date, period: Period) => {
  if (period === 'DAILY') return new Date(date);
  if (period === 'WEEKLY') return new Date(date.getTime() + 6 * DAY_MS);
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
};

const daysBetween = (start: Date, end: Date) => {
  const startUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const endUtc = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.floor((endUtc - startUtc) / DAY_MS) + 1;
};

const periodOffsetForDate = (baselineStart: Date, offset: number, daysPerBucket: number) => {
  const start = new Date(baselineStart);
  start.setDate(start.getDate() + offset);
  const end = new Date(start);
  end.setDate(end.getDate() + daysPerBucket - 1);
  return { start, end };
};

const countPeriodsInRange = (start: Date, end: Date, period: Period) => {
  let count = 0;
  for (let cursor = normalizePeriod(start, period); cursor <= end; ) {
    count += 1;
    if (period === 'DAILY') cursor.setDate(cursor.getDate() + 1);
    else if (period === 'WEEKLY') cursor.setDate(cursor.getDate() + 7);
    else cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }
  return count;
};

const metrics: Array<{ value: Metric; label: string }> = [
  { value: 'PROFIT', label: '' },
  { value: 'REVENUE', label: '' },
  { value: 'EXPENSES', label: '' },
];
const periods: Array<{ value: Period; label: string }> = [
  { value: 'DAILY', label: '' },
  { value: 'WEEKLY', label: '' },
  { value: 'MONTHLY', label: '' },
];

const metricValue = (records: RecordRow[], metric: Metric) => records.reduce((sum, record) => {
  const value = Number(record.amountKes || 0);
  const expenses = value + Number(record.feesKes || 0);
  if (metric === 'REVENUE' && record.recordType === 'REVENUE') return sum + value;
  if (metric === 'EXPENSES' && record.recordType === 'EXPENSE') return sum + expenses;
  if (metric === 'PROFIT') {
    if (record.recordType === 'REVENUE') return sum + value;
    if (record.recordType === 'EXPENSE') return sum - expenses;
  }
  return sum;
}, 0);

const TargetSeriesChart = ({
  target,
  records,
  fromDate,
  toDate,
  formatMoney,
}: {
  target: Target;
  records: RecordRow[];
  fromDate: Date;
  toDate: Date;
  formatMoney: (amount: number) => string;
}) => {
  const t = useBusinessPerformanceTranslation();
  const targetRangeStart = parseDateInput(target.startDate);
  const targetRangeEnd = parseDateInput(target.endDate);
  const baselineRange = target.method === 'HISTORICAL' ? getBaselineRange(target) : null;
  const baselineStart = baselineRange?.start || null;
  const baselineEnd = baselineRange?.end || null;
  const historicalDataAvailable = target.method !== 'HISTORICAL'
    || (!!baselineStart && !!baselineEnd && records.some(record => {
      const time = new Date(record.occurredAt).getTime();
      return Number.isFinite(time)
        && time >= baselineStart.getTime()
        && time < baselineEnd.getTime() + DAY_MS;
    }));
  useEffect(() => {
    if (target.method !== 'HISTORICAL') return;

    const summarizeRange = (start: Date | null, end: Date | null) => {
      if (!start || !end || start > end) {
        return { valid: false, recordCount: 0, revenueCount: 0, expenseCount: 0, otherCount: 0, accountCount: 0 };
      }
      const startTime = startOfDay(start).getTime();
      const endTime = startOfDay(end).getTime() + DAY_MS;
      const matchingRecords = records.filter(record => {
        const time = new Date(record.occurredAt).getTime();
        return Number.isFinite(time) && time >= startTime && time < endTime;
      });
      return {
        valid: true,
        recordCount: matchingRecords.length,
        revenueCount: matchingRecords.filter(record => record.recordType === 'REVENUE').length,
        expenseCount: matchingRecords.filter(record => record.recordType === 'EXPENSE').length,
        otherCount: matchingRecords.filter(
          record => record.recordType !== 'REVENUE' && record.recordType !== 'EXPENSE'
        ).length,
        accountCount: new Set(matchingRecords.map(record => record.businessAccount)).size,
      };
    };

    const selectedFrom = startOfDay(fromDate);
    const selectedThrough = startOfDay(toDate);
    const targetFrom = targetRangeStart;
    const targetThrough = targetRangeEnd;
    const actualFrom = targetFrom && selectedFrom > targetFrom ? selectedFrom : targetFrom;
    const actualThrough = targetThrough && selectedThrough < targetThrough ? selectedThrough : targetThrough;
    const baselineSummary = summarizeRange(baselineStart, baselineEnd);
    const selectedDateSummary = summarizeRange(selectedFrom, selectedThrough);
    const selectedSummary = summarizeRange(actualFrom, actualThrough);

    console.info('[BusinessTargets] Historical target record diagnostic', {
      targetId: target.id,
      targetName: target.name,
      metric: target.metric,
      period: target.period,
      targetStartDate: target.startDate,
      targetEndDate: target.endDate,
      selectedChartStartDate: localDateString(fromDate),
      selectedChartEndDate: localDateString(toDate),
      actualCheckStartDate: actualFrom ? localDateString(actualFrom) : null,
      actualCheckEndDate: actualThrough ? localDateString(actualThrough) : null,
      targetOverlapsSelectedChart: !!actualFrom && !!actualThrough && actualFrom <= actualThrough,
      baselineStartDate: baselineStart ? localDateString(baselineStart) : null,
      baselineEndDate: baselineEnd ? localDateString(baselineEnd) : null,
      selectedDateRecords: selectedDateSummary,
      selectedActualRecords: selectedSummary,
      baselineRecords: baselineSummary,
      recordsReceived: records.length,
      historicalDataAvailable,
    });
  }, [
    target.id,
    target.name,
    target.method,
    target.metric,
    target.period,
    target.startDate,
    target.endDate,
    target.baselineYear,
    target.baselineStartDate,
    target.baselineEndDate,
    records,
    fromDate.getTime(),
    toDate.getTime(),
    historicalDataAvailable,
  ]);
  const [selectedPointIndex, setSelectedPointIndex] = useState<number | null>(null);
  const points = useMemo(() => {
    if (!targetRangeStart || !targetRangeEnd) return [];
    const selectedFrom = startOfDay(fromDate);
    const selectedThrough = startOfDay(toDate);
    const targetThrough = new Date(targetRangeEnd.getTime() + DAY_MS - 1);
    const from = selectedFrom > targetRangeStart ? selectedFrom : targetRangeStart;
    const through = selectedThrough < targetThrough ? selectedThrough : targetThrough;
    const rangeStart = targetRangeStart;
    const rangeEnd = targetRangeEnd;
    if (from > through) return [];

    const spanDays = daysBetween(from, through);
    const buckets: Array<{
      label: string;
      date: Date;
      endDate: Date;
      actual: number;
      target?: number;
      hourly?: boolean;
    }> = [];
    if (spanDays === 1) {
      return Array.from({ length: 24 }, (_, hour) => {
        const date = new Date(from);
        date.setHours(hour, 0, 0, 0);
        const endDate = new Date(date.getTime() + 60 * 60 * 1000 - 1);
        const actualRecords = records.filter(record => {
          const time = new Date(record.occurredAt).getTime();
          return Number.isFinite(time) && time >= date.getTime() && time <= endDate.getTime();
        });
        const actual = target.method === 'FORMULA'
          ? metricValue(actualRecords, 'REVENUE')
          : metricValue(actualRecords, target.metric);
        const rangeEndInclusive = new Date(rangeEnd.getTime() + DAY_MS - 1);
        const applies = date <= rangeEndInclusive && endDate >= rangeStart;
        let targetValue: number | undefined;
        if (applies && target.method === 'FIXED') {
          const hoursPerPeriod = target.period === 'DAILY'
            ? 24
            : target.period === 'WEEKLY'
              ? 24 * 7
              : new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() * 24;
          targetValue = Number(target.amountKes) / hoursPerPeriod;
        }
        if (applies && target.method === 'FORMULA') {
          const expenses = metricValue(actualRecords, 'EXPENSES');
          targetValue = expenses * (1 + Number(target.marginPercent || 0) / 100);
        }
        if (
          applies
          && historicalDataAvailable
          && target.method === 'HISTORICAL'
          && baselineStart
          && baselineEnd
          && rangeStart
        ) {
          const comparisonStart = new Date(baselineStart);
          comparisonStart.setDate(comparisonStart.getDate() + daysBetween(rangeStart, date) - 1);
          comparisonStart.setHours(hour, 0, 0, 0);
          const comparisonEnd = new Date(comparisonStart.getTime() + 60 * 60 * 1000 - 1);
          const baselineThrough = new Date(baselineEnd.getTime() + DAY_MS - 1);
          if (comparisonStart <= baselineThrough && comparisonEnd >= baselineStart) {
            const baselineRecords = records.filter(record => {
              const time = new Date(record.occurredAt).getTime();
              return Number.isFinite(time)
                && time >= comparisonStart.getTime()
                && time <= Math.min(comparisonEnd.getTime(), baselineThrough.getTime());
            });
            targetValue = metricValue(baselineRecords, target.metric);
          }
        }
        return {
          date,
          endDate,
          label: date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
          actual,
          target: targetValue,
          hourly: true,
        };
      });
    }

    const daysPerBucket = Math.max(1, Math.ceil(spanDays / 30));
    for (let index = 0; index < Math.ceil(spanDays / daysPerBucket); index += 1) {
      const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + index * daysPerBucket);
      const bucketLastDay = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate() + daysPerBucket - 1
      );
      const endDate = bucketLastDay > through ? through : bucketLastDay;
      const clippedStart = date < rangeStart ? rangeStart : date;
      const clippedEnd = endDate > rangeEnd ? rangeEnd : endDate;
      const applies = clippedStart <= clippedEnd;
      const actualRecords = records.filter(record => {
        const time = new Date(record.occurredAt).getTime();
        return Number.isFinite(time) && time >= date.getTime() && time < endDate.getTime() + DAY_MS;
      });
      const targetRecords = records.filter(record => {
        const time = new Date(record.occurredAt).getTime();
        return Number.isFinite(time)
          && time >= clippedStart.getTime()
          && time < clippedEnd.getTime() + DAY_MS;
      });
      const actual = target.method === 'FORMULA'
        ? metricValue(actualRecords, 'REVENUE')
        : metricValue(actualRecords, target.metric);
      let targetValue: number | undefined;
      if (applies && target.method === 'FIXED') {
        targetValue = Number(target.amountKes) * countPeriodsInRange(clippedStart, clippedEnd, target.period);
      }
      if (applies && target.method === 'FORMULA') {
        const formulaTarget = metricValue(targetRecords, 'EXPENSES')
          * (1 + Number(target.marginPercent || 0) / 100);
        targetValue = targetValue === undefined ? formulaTarget : targetValue + formulaTarget;
      }
      if (applies && historicalDataAvailable && target.method === 'HISTORICAL' && baselineStart && baselineEnd) {
        const bucketOffset = daysBetween(rangeStart, clippedStart) - 1;
        const baselineOffset = periodOffsetForDate(
          baselineStart,
          bucketOffset,
          daysBetween(clippedStart, clippedEnd)
        );
        const comparisonStart = new Date(baselineOffset.start);
        const comparisonEnd = new Date(baselineOffset.end);
        const clippedComparisonStart = comparisonStart < baselineStart ? baselineStart : comparisonStart;
        const clippedComparisonEnd = comparisonEnd > baselineEnd ? baselineEnd : comparisonEnd;
        if (clippedComparisonStart > clippedComparisonEnd) {
          targetValue = undefined;
        } else {
          const baselineRecords = records.filter(record => {
            const time = new Date(record.occurredAt).getTime();
            return Number.isFinite(time)
              && time >= clippedComparisonStart.getTime()
              && time < clippedComparisonEnd.getTime() + DAY_MS;
          });
          targetValue = metricValue(baselineRecords, target.metric);
        }
      }
      const startLabel = date.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });
      const endLabel = endDate.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });
      buckets.push({
        date,
        endDate,
        label: daysPerBucket === 1 ? startLabel : `${startLabel}–${endLabel}`,
        actual,
        target: targetValue,
        hourly: false,
      });
    }

    return buckets;
  }, [target, records, fromDate, toDate, historicalDataAvailable, baselineStart, baselineEnd, targetRangeStart, targetRangeEnd]);

  if (!points.length) return null;
  const selectedPoint = points[selectedPointIndex == null ? points.length - 1 : Math.min(selectedPointIndex, points.length - 1)];

  const width = Math.max(360, points.length * 68);
  const height = 190;
  const padding = { top: 16, right: 16, bottom: 36, left: 76 };
  const values = points.flatMap(point => [point.actual, ...(point.target === undefined ? [] : [point.target])]);
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const tickValues = Array.from({ length: 5 }, (_, index) =>
    max - ((max - min) * index) / 4
  );
  const scaleY = (value: number) =>
    padding.top + ((max - value) / (max - min || 1)) * (height - padding.top - padding.bottom);
  const x = (index: number) =>
    padding.left + index * ((width - padding.left - padding.right) / Math.max(1, points.length - 1));
  const actualPoints = points.map((point, index) => `${x(index)},${scaleY(point.actual)}`).join(' ');
  const targetPoints = points
    .map((point, index) => point.target === undefined ? null : `${x(index)},${scaleY(point.target)}`)
    .filter(Boolean)
    .join(' ');
  const historical = target.method === 'HISTORICAL';

  return (
    <View style={{ marginTop: 16 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
        <Text style={{ color: '#1769aa', fontWeight: '700', marginRight: 14 }}>
          — {t('targetActualLabel', {
            metric: t(target.method === 'FORMULA' ? 'revenue' : target.metric.toLowerCase() as 'profit' | 'revenue' | 'expenses'),
          })}
        </Text>
        <Text style={{ color: '#b42318', fontWeight: '700' }}>
          {historical ? `- - ${t('targetBaselineLabel')}` : `- - ${t('targetGoalLabel')}`}
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <Svg width={width} height={height}>
          {tickValues.map((value, index) => {
            const y = scaleY(value);
            return (
              <React.Fragment key={`y-tick-${index}`}>
                <Line
                  x1={padding.left}
                  x2={width - padding.right}
                  y1={y}
                  y2={y}
                  stroke={value === 0 ? '#758795' : '#dce4e9'}
                  strokeWidth={value === 0 ? 1.2 : 1}
                />
                <SvgText
                  x={padding.left - 7}
                  y={y + 4}
                  fill="#63727d"
                  fontSize="10"
                  textAnchor="end"
                >
                  {formatMoney(value)}
                </SvgText>
              </React.Fragment>
            );
          })}
          <Polyline points={actualPoints} fill="none" stroke="#1769aa" strokeWidth={2.5} />
          {targetPoints.length > 0 && (
            <Polyline
              points={targetPoints}
              fill="none"
              stroke="#b42318"
              strokeWidth={2}
              strokeDasharray="5,4"
            />
          )}
          {points.map((point, index) => (
            <React.Fragment key={`${point.label}-${index}`}>
              <SvgText
                x={x(index)}
                y={height - 12}
                fill="#63727d"
                fontSize="9"
                textAnchor="middle"
              >
                {point.label}
              </SvgText>
              <Circle
                cx={x(index)}
                cy={scaleY(point.actual)}
                r={selectedPoint === point ? 5 : 3}
                fill="#1769aa"
              />
              <Circle
                cx={x(index)}
                cy={scaleY(point.actual)}
                r={12}
                fill="transparent"
                onPress={() => setSelectedPointIndex(index)}
              />
              {point.target !== undefined && (
                <>
                  <Circle
                    cx={x(index)}
                    cy={scaleY(point.target)}
                    r={selectedPoint === point ? 5 : 3}
                    fill="#b42318"
                  />
                  <Circle
                    cx={x(index)}
                    cy={scaleY(point.target)}
                    r={12}
                    fill="transparent"
                    onPress={() => setSelectedPointIndex(index)}
                  />
                </>
              )}
            </React.Fragment>
          ))}
        </Svg>
      </ScrollView>
      <Text style={{ color: '#344955', fontSize: 12, marginTop: 4, fontWeight: '700' }}>
        {t('transactionDate', {
          date: selectedPoint.hourly
              ? `${selectedPoint.date.toLocaleDateString()} ${selectedPoint.date.toLocaleTimeString(undefined, { hour: 'numeric' })}–${new Date(selectedPoint.endDate.getTime() + 1).toLocaleTimeString(undefined, { hour: 'numeric' })}`
            : selectedPoint.date.toLocaleDateString() === selectedPoint.endDate.toLocaleDateString()
              ? selectedPoint.date.toLocaleDateString()
              : `${selectedPoint.date.toLocaleDateString()} – ${selectedPoint.endDate.toLocaleDateString()}`,
        })}
      </Text>
      <Text style={{ color: '#63727d', fontSize: 12, marginTop: 2 }}>
        {t('targetActualLabel', {
          metric: t(target.method === 'FORMULA' ? 'revenue' : target.metric.toLowerCase() as 'profit' | 'revenue' | 'expenses'),
        })}: {formatMoney(selectedPoint.actual)}
        {selectedPoint.target === undefined
          ? ''
          : ` · ${historical ? t('targetBaselineLabel') : t('targetGoalLabel')}: ${formatMoney(selectedPoint.target)}`}
      </Text>
      {!historicalDataAvailable && (
        <Text style={{ color: '#a15c00', fontSize: 12, marginTop: 5 }}>
          {t('noHistoricalRecords', {
            year: baselineStart && baselineEnd
              ? `${localDateString(baselineStart)} – ${localDateString(baselineEnd)}`
              : '',
          })}
        </Text>
      )}
    </View>
  );
};

const BusinessTargets = ({
  business,
  organizationId,
  records,
  fromDate,
  toDate,
  email,
  formatMoney,
  onTargetsChange,
  readOnly = false,
}: Props) => {
  const t = useBusinessPerformanceTranslation();
  const [targets, setTargets] = useState<Target[]>([]);
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [deleteCandidate, setDeleteCandidate] = useState<Target | null>(null);
  const [deletingTarget, setDeletingTarget] = useState(false);
  const [deleteTargetError, setDeleteTargetError] = useState(false);
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingTargetId, setEditingTargetId] = useState('');
  const [name, setName] = useState('');
  const [method, setMethod] = useState<Method>('FIXED');
  const [metric, setMetric] = useState<Metric>('PROFIT');
  const [period, setPeriod] = useState<Period>('DAILY');
  const [amount, setAmount] = useState('');
  const [baselineStartDate, setBaselineStartDate] = useState(() =>
    defaultBaselineDates(localDateString(fromDate), localDateString(toDate)).start
  );
  const [baselineEndDate, setBaselineEndDate] = useState(() =>
    defaultBaselineDates(localDateString(fromDate), localDateString(toDate)).end
  );
  const [marginPercent, setMarginPercent] = useState('25');
  const [startDate, setStartDate] = useState(localDateString(fromDate));
  const [endDate, setEndDate] = useState(localDateString(toDate));
  const [datePickerTarget, setDatePickerTarget] = useState<
    'start' | 'end' | 'baselineStart' | 'baselineEnd' | null
  >(null);

  const loadTargets = useCallback(async () => {
    let allTargets: Target[] = [];
    let nextToken: string | null = null;
    do {
      const result: any = await client.graphql({
        query: organizationId
          ? businessPerformanceTargetsByOrganization
          : businessPerformanceTargetsByBusiness,
        variables: {
          ...(organizationId
            ? { organizationId }
            : { businessAccount: business.BusKntct }),
          limit: 500,
          nextToken,
        },
      });
      const page = organizationId
        ? result?.data?.businessPerformanceTargetsByOrganization
        : result?.data?.businessPerformanceTargetsByBusiness;
      allTargets = allTargets.concat(page?.items || []);
      nextToken = page?.nextToken || null;
    } while (nextToken);
    setTargets(allTargets);
    onTargetsChange?.(allTargets);
    setSelectedTargetId(current => allTargets.some(target => target.id === current) ? current : allTargets[0]?.id || '');
  }, [business.BusKntct, onTargetsChange, organizationId]);

  useEffect(() => {
    loadTargets().catch(error => {
      console.error('Failed to load business performance targets:', error);
      Alert.alert(t('loadTargetsFailed'), t('tryAgain'));
    });
  }, [loadTargets, t]);

  const selectedTarget = useMemo(
    () => targets.find(target => target.id === selectedTargetId) || null,
    [targets, selectedTargetId]
  );

  const resetForm = () => {
    setVisible(false);
    setDatePickerTarget(null);
    setEditingTargetId('');
    setName('');
    setMethod('FIXED');
    setMetric('PROFIT');
    setPeriod('DAILY');
    setAmount('');
    const baseline = defaultBaselineDates(localDateString(fromDate), localDateString(toDate));
    setBaselineStartDate(baseline.start);
    setBaselineEndDate(baseline.end);
    setMarginPercent('25');
    setStartDate(localDateString(fromDate));
    setEndDate(localDateString(toDate));
  };

  const saveTarget = async () => {
    const starts = parseDateInput(startDate);
    const ends = parseDateInput(endDate);
    const baselineStarts = parseDateInput(baselineStartDate);
    const baselineEnds = parseDateInput(baselineEndDate);
    const amountValue = Number(amount);
    const marginValue = Number(marginPercent);
    const today = startOfDay(new Date());
    if (!name.trim()) return Alert.alert(t('enterTargetName'));
    if (!starts || !ends || starts > ends) return Alert.alert(t('validTargetRange'));
    if (method === 'FIXED' && (!Number.isFinite(amountValue) || amountValue <= 0)) {
      return Alert.alert(t('validTargetAmount'));
    }
    if (method === 'HISTORICAL' && (
      !baselineStarts
      || !baselineEnds
      || baselineStarts > baselineEnds
      || baselineEnds >= starts
      || baselineEnds > today
    )) {
      return Alert.alert(t('baselineBeforeStart'));
    }
    if (method === 'FORMULA' && (!Number.isFinite(marginValue) || marginValue < 0 || marginValue > 10000)) {
      return Alert.alert(t('validMargin'));
    }

    setSaving(true);
    try {
      const targetInput = {
        businessAccount: organizationId ? null : business.BusKntct,
        organizationId: organizationId || null,
        name: name.trim(),
        method,
        metric: method === 'FORMULA' ? 'REVENUE' : metric,
        period,
        amountKes: method === 'FIXED' ? amountValue : null,
        baselineYear: null,
        baselineStartDate: method === 'HISTORICAL' ? baselineStartDate : null,
        baselineEndDate: method === 'HISTORICAL' ? baselineEndDate : null,
        marginPercent: method === 'FORMULA' ? marginValue : null,
        startDate,
        endDate,
        ...(!editingTargetId ? { createdByEmail: email } : {}),
      };
      const result: any = await client.graphql({
        query: editingTargetId ? updateBusinessPerformanceTarget : createBusinessPerformanceTarget,
        variables: {
          input: {
            ...targetInput,
            ...(editingTargetId ? { id: editingTargetId } : {}),
          },
        },
      });
      const savedTarget = editingTargetId
        ? result?.data?.updateBusinessPerformanceTarget
        : result?.data?.createBusinessPerformanceTarget;
      if (!savedTarget?.id) {
        throw new Error(t('saveTargetFailed'));
      }
      await loadTargets();
      setSelectedTargetId(savedTarget.id);
      resetForm();
    } catch (error) {
      console.error('Failed to save business performance target:', error);
      Alert.alert(t('saveTargetFailed'), t('checkDetails'));
    } finally {
      setSaving(false);
    }
  };

  const editSelectedTarget = () => {
    if (!selectedTarget) return;
    setEditingTargetId(selectedTarget.id);
    setName(selectedTarget.name);
    setMethod(selectedTarget.method);
    setMetric(selectedTarget.metric);
    setPeriod(selectedTarget.period);
    setAmount(selectedTarget.amountKes == null ? '' : String(selectedTarget.amountKes));
    const baselineRange = getBaselineRange(selectedTarget);
    setBaselineStartDate(
      selectedTarget.baselineStartDate || (baselineRange && localDateString(baselineRange.start))
      || defaultBaselineDates(selectedTarget.startDate, selectedTarget.endDate).start
    );
    setBaselineEndDate(
      selectedTarget.baselineEndDate || (baselineRange && localDateString(baselineRange.end))
      || defaultBaselineDates(selectedTarget.startDate, selectedTarget.endDate).end
    );
    setMarginPercent(selectedTarget.marginPercent == null ? '25' : String(selectedTarget.marginPercent));
    setStartDate(selectedTarget.startDate);
    setEndDate(selectedTarget.endDate);
    setDatePickerTarget(null);
    setVisible(true);
  };

  const prepareNewTarget = () => {
    setEditingTargetId('');
    setStartDate(localDateString(fromDate));
    setEndDate(localDateString(toDate));
    const baseline = defaultBaselineDates(localDateString(fromDate), localDateString(toDate));
    setBaselineStartDate(baseline.start);
    setBaselineEndDate(baseline.end);
    setDatePickerTarget(null);
    setVisible(true);
  };

  const openNewTarget = () => {
    if (Platform.OS === 'web') {
      prepareNewTarget();
      return;
    }
    Alert.alert(t('setTarget'), t('targetDateHelp'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('setTarget'), onPress: prepareNewTarget },
    ]);
  };

  const dateButton = (
    label: string,
    value: string,
    target: 'start' | 'end' | 'baselineStart' | 'baselineEnd'
  ) => {
    const date = parseDateInput(value);
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${date?.toLocaleDateString() || value}`}
        onPress={() => setDatePickerTarget(target)}
        style={[inputStyle, { justifyContent: 'center', minHeight: 44 }]}
      >
        <Text style={{ color: date ? '#243a4a' : '#63727d' }}>
          {date ? date.toLocaleDateString() : t('selectDate')}
        </Text>
      </TouchableOpacity>
    );
  };
  const today = startOfDay(new Date());
  const dayBeforeTargetStart = parseDateInput(startDate)
    ? new Date((parseDateInput(startDate) as Date).getTime() - DAY_MS)
    : today;
  const baselineLatestDate = dayBeforeTargetStart < today ? dayBeforeTargetStart : today;
  const baselineEnd = parseDateInput(baselineEndDate);
  const baselineStartMaximum = baselineEnd && baselineEnd < baselineLatestDate
    ? baselineEnd
    : baselineLatestDate;
  const selectedPickerDate = datePickerTarget === 'start' ? parseDateInput(startDate)
    : datePickerTarget === 'end' ? parseDateInput(endDate)
      : datePickerTarget === 'baselineStart' ? parseDateInput(baselineStartDate)
        : parseDateInput(baselineEndDate);
  const pickerMinimumDate = datePickerTarget === 'end'
    ? parseDateInput(startDate)
    : datePickerTarget === 'baselineEnd'
      ? parseDateInput(baselineStartDate)
      : undefined;
  const pickerMaximumDate = datePickerTarget === 'start'
    ? parseDateInput(endDate)
    : datePickerTarget === 'baselineStart'
      ? baselineStartMaximum
      : datePickerTarget === 'baselineEnd'
        ? baselineLatestDate
        : undefined;
  const applyTargetDate = (selectedDate: Date) => {
    if (datePickerTarget === 'start') {
      setStartDate(localDateString(selectedDate));
      const previousDay = new Date(startOfDay(selectedDate).getTime() - DAY_MS);
      const latestBaselineDate = previousDay < today ? previousDay : today;
      const currentBaselineEnd = parseDateInput(baselineEndDate);
      const nextBaselineEnd = currentBaselineEnd && currentBaselineEnd <= latestBaselineDate
        ? currentBaselineEnd
        : latestBaselineDate;
      const currentBaselineStart = parseDateInput(baselineStartDate);
      if (currentBaselineEnd !== nextBaselineEnd) {
        setBaselineEndDate(localDateString(nextBaselineEnd));
      }
      if (!currentBaselineStart || currentBaselineStart > nextBaselineEnd) {
        setBaselineStartDate(localDateString(nextBaselineEnd));
      }
    } else if (datePickerTarget === 'end') {
      setEndDate(localDateString(selectedDate));
    } else if (datePickerTarget === 'baselineStart') {
      setBaselineStartDate(localDateString(selectedDate));
    } else {
      setBaselineEndDate(localDateString(selectedDate));
    }
    setDatePickerTarget(null);
  };

  const removeSelectedTarget = () => {
    if (!selectedTarget) return;
    setDeleteTargetError(false);
    setDeleteCandidate(selectedTarget);
  };

  const confirmDeleteTarget = async () => {
    if (!deleteCandidate || deletingTarget) return;
    setDeletingTarget(true);
    setDeleteTargetError(false);
    try {
      const result: any = await client.graphql({
        query: deleteBusinessPerformanceTarget,
        variables: { input: { id: deleteCandidate.id } },
      });
      if (result?.errors?.length || result?.data?.deleteBusinessPerformanceTarget?.id !== deleteCandidate.id) {
        throw new Error(
          result?.errors?.map((error: { message?: string }) => error.message).filter(Boolean).join('; ')
          || 'The backend did not confirm the target deletion.'
        );
      }

      const remainingTargets = targets.filter(target => target.id !== deleteCandidate.id);
      setTargets(remainingTargets);
      onTargetsChange?.(remainingTargets);
      setSelectedTargetId(remainingTargets[0]?.id || '');
      setDeleteCandidate(null);
    } catch (error) {
      console.error('Failed to delete business performance target:', error);
      setDeleteTargetError(true);
    } finally {
      setDeletingTarget(false);
    }
  };

  const toggleOption = <T extends string,>(
    options: Array<{ value: T; label: string }>,
    selected: T,
    onSelect: (value: T) => void
  ) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
      {options.map(option => (
        <TouchableOpacity
          key={option.value}
          onPress={() => onSelect(option.value)}
          style={{
            paddingVertical: 7,
            paddingHorizontal: 10,
            borderRadius: 16,
            marginRight: 6,
            marginBottom: 6,
            backgroundColor: selected === option.value ? '#1678b9' : '#eef3f6',
          }}
        >
          <Text style={{ color: selected === option.value ? '#fff' : '#344955', fontSize: 12, fontWeight: '700' }}>
            {option.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <View style={{ marginTop: 20, padding: 14, borderRadius: 12, backgroundColor: '#f8fafb' }}>
      <Text style={{ fontWeight: '800', color: '#243a4a', fontSize: 16 }}>{t('businessTargets')}</Text>
      <Text style={{ marginTop: 5, color: '#63727d', fontSize: 12 }}>
        {t('targetSummary')}
      </Text>

      {targets.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 11 }}>
          {targets.map(target => (
            <TouchableOpacity
              key={target.id}
              onPress={() => setSelectedTargetId(target.id)}
              style={{
                backgroundColor: selectedTargetId === target.id ? '#1678b9' : '#e8eef2',
                paddingVertical: 8,
                paddingHorizontal: 11,
                borderRadius: 18,
                marginRight: 7,
              }}
            >
              <Text style={{ color: selectedTargetId === target.id ? '#fff' : '#344955', fontWeight: '700', fontSize: 12 }}>
                {target.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {selectedTarget ? (
        <>
          <Text style={{ color: '#344955', fontSize: 12, marginTop: 8 }}>
            {selectedTarget.method === 'HISTORICAL'
              ? t('historicalComparedWith', {
                metric: t(selectedTarget.metric.toLowerCase() as 'profit' | 'revenue' | 'expenses'),
                year: (() => {
                  const range = getBaselineRange(selectedTarget);
                  return range
                    ? `${localDateString(range.start)} – ${localDateString(range.end)}`
                    : '';
                })(),
              })
              : selectedTarget.method === 'FIXED'
                ? t('fixedTargetPer', {
                  metric: t(selectedTarget.metric.toLowerCase() as 'profit' | 'revenue' | 'expenses'),
                  amount: formatMoney(Number(selectedTarget.amountKes || 0)),
                  period: t(selectedTarget.period.toLowerCase() as 'daily' | 'weekly' | 'monthly'),
                })
                : t('formulaTargetPer', {
                  factor: 1 + Number(selectedTarget.marginPercent || 0) / 100,
                  period: t(selectedTarget.period.toLowerCase() as 'daily' | 'weekly' | 'monthly'),
                })}
          </Text>
          <TargetSeriesChart
            target={selectedTarget}
            records={records}
            fromDate={fromDate}
            toDate={toDate}
            formatMoney={formatMoney}
          />
          {!readOnly && (
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <TouchableOpacity onPress={editSelectedTarget} style={{ marginRight: 18 }}>
                <Text style={{ color: '#1678b9', fontWeight: '700' }}>{t('editTarget')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={removeSelectedTarget}>
                <Text style={{ color: '#b42318', fontWeight: '700' }}>{t('deleteTarget')}</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      ) : (
        <Text style={{ color: '#63727d', marginTop: 10, fontSize: 12 }}>{t('noTargets')}</Text>
      )}

      {!readOnly && (
        <TouchableOpacity
          onPress={openNewTarget}
          style={{ marginTop: 12, padding: 12, borderRadius: 9, backgroundColor: '#1678b9', alignItems: 'center' }}
        >
          <Text style={{ color: '#fff', fontWeight: '800' }}>{t('setTarget')}</Text>
        </TouchableOpacity>
      )}

      <Modal visible={visible} transparent animationType="slide" onRequestClose={resetForm}>
        <View style={{ flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)', padding: 16 }}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ backgroundColor: '#fff', borderRadius: 14, padding: 18, marginVertical: 28 }}
          >
            <Text style={{ color: '#243a4a', fontWeight: '800', fontSize: 19 }}>
              {editingTargetId ? t('editTarget') : t('createTarget')}
            </Text>
            <Text style={{ color: '#63727d', fontSize: 12, marginTop: 4 }}>{business.busName}</Text>

            <Text style={fieldLabel}>{t('targetName')}</Text>
            <TextInput value={name} onChangeText={setName} placeholder={t('targetName')} style={inputStyle} />

            <Text style={fieldLabel}>{t('targetMethod')}</Text>
            {toggleOption([
              { value: 'HISTORICAL', label: t('historicalYear') },
              { value: 'FIXED', label: t('fixedAmount') },
              { value: 'FORMULA', label: t('revenueVsExpenses') },
            ], method, (value: Method) => setMethod(value))}

            {method !== 'FORMULA' && (
              <>
                <Text style={fieldLabel}>{t('metric')}</Text>
                {toggleOption(metrics.map(option => ({
                  ...option,
                  label: t(option.value.toLowerCase() as 'profit' | 'revenue' | 'expenses'),
                })), metric, (value: Metric) => setMetric(value))}
              </>
            )}

            <Text style={fieldLabel}>{t('compareBy')}</Text>
            {toggleOption(periods.map(option => ({
              ...option,
              label: t(option.value.toLowerCase() as 'daily' | 'weekly' | 'monthly'),
            })), period, (value: Period) => setPeriod(value))}

            {method === 'HISTORICAL' && (
              <>
                <Text style={fieldLabel}>{t('baselineYear')}</Text>
                <View style={{ flexDirection: 'row' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#63727d', fontSize: 12, marginBottom: 4 }}>{t('from')}</Text>
                    {dateButton(t('from'), baselineStartDate, 'baselineStart')}
                  </View>
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={{ color: '#63727d', fontSize: 12, marginBottom: 4 }}>{t('to')}</Text>
                    {dateButton(t('to'), baselineEndDate, 'baselineEnd')}
                  </View>
                </View>
              </>
            )}
            {method === 'FIXED' && (
              <>
                <Text style={fieldLabel}>{t('targetAmountChf')}</Text>
                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  placeholder="25000000"
                  style={inputStyle}
                />
              </>
            )}
            {method === 'FORMULA' && (
              <>
                <Text style={fieldLabel}>{t('revenueMargin')}</Text>
                <TextInput
                  value={marginPercent}
                  onChangeText={setMarginPercent}
                  keyboardType="decimal-pad"
                  placeholder="25"
                  style={inputStyle}
                />
                <Text style={{ color: '#63727d', fontSize: 12, marginTop: 3 }}>
                  {t('formulaExplanation')}
                </Text>
              </>
            )}

            <Text style={fieldLabel}>{t('targetStarts')}</Text>
            {dateButton(t('targetStartDate'), startDate, 'start')}
            <Text style={fieldLabel}>{t('targetEnds')}</Text>
            {dateButton(t('targetEndDate'), endDate, 'end')}
            {datePickerTarget && Platform.OS !== 'web' && (
              <DateTimePicker
                value={selectedPickerDate || new Date()}
                mode="date"
                display="default"
                minimumDate={pickerMinimumDate}
                maximumDate={pickerMaximumDate}
                onChange={(_, selectedDate) => {
                  if (selectedDate) applyTargetDate(selectedDate);
                  setDatePickerTarget(null);
                }}
              />
            )}
            <CalendarPicker
              visible={Platform.OS === 'web' && Boolean(datePickerTarget)}
              date={selectedPickerDate || new Date()}
              minimumDate={pickerMinimumDate}
              maximumDate={pickerMaximumDate}
              cancelLabel={t('cancel')}
              applyLabel={t('selectDate')}
              onClose={() => setDatePickerTarget(null)}
              onSelect={applyTargetDate}
            />

            <View style={{ flexDirection: 'row', marginTop: 18 }}>
              <TouchableOpacity
                onPress={resetForm}
                disabled={saving}
                style={{ flex: 1, padding: 12, borderRadius: 8, backgroundColor: '#eef3f6', alignItems: 'center', marginRight: 8 }}
              >
                <Text style={{ color: '#344955', fontWeight: '700' }}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={saveTarget}
                disabled={saving}
                style={{ flex: 1, padding: 12, borderRadius: 8, backgroundColor: '#1678b9', alignItems: 'center' }}
              >
                <Text style={{ color: '#fff', fontWeight: '800' }}>
                  {saving ? t('saving') : editingTargetId ? t('editTarget') : t('saveEntry')}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={deleteCandidate !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deletingTarget) setDeleteCandidate(null);
        }}
      >
        <View style={{
          flex: 1,
          justifyContent: 'center',
          backgroundColor: 'rgba(0,0,0,0.45)',
          padding: 20,
        }}>
          <View style={{
            width: '100%',
            maxWidth: 420,
            alignSelf: 'center',
            borderRadius: 14,
            padding: 20,
            backgroundColor: '#fff',
          }}>
            <Text style={{ color: '#243a4a', fontWeight: '800', fontSize: 18 }}>
              {t('deleteTargetConfirm')}
            </Text>
            <Text style={{ color: '#63727d', marginTop: 8 }}>
              {t('targetName')}: {deleteCandidate?.name}
            </Text>
            {deleteTargetError && (
              <Text accessibilityRole="alert" style={{ color: '#b42318', marginTop: 10 }}>
                {t('deleteTargetFailed')}. {t('tryAgain')}
              </Text>
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 20 }}>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={deletingTarget}
                onPress={() => setDeleteCandidate(null)}
                style={{ paddingVertical: 10, paddingHorizontal: 14, marginRight: 8 }}
              >
                <Text style={{ color: '#344955', fontWeight: '700' }}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={deletingTarget}
                onPress={confirmDeleteTarget}
                style={{
                  minWidth: 96,
                  flexDirection: 'row',
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  borderRadius: 8,
                  backgroundColor: deletingTarget ? '#9a5960' : '#b42318',
                }}
              >
                {deletingTarget && <ActivityIndicator size="small" color="#fff" style={{ marginRight: 7 }} />}
                <Text style={{ color: '#fff', fontWeight: '700' }}>{t('deleteTarget')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const fieldLabel = { color: '#344955', fontWeight: '700' as const, marginTop: 12, marginBottom: 5 };
const inputStyle = {
  borderWidth: 1,
  borderColor: '#d4dde3',
  borderRadius: 8,
  paddingHorizontal: 11,
  paddingVertical: 9,
  color: '#243a4a',
};

export default BusinessTargets;
