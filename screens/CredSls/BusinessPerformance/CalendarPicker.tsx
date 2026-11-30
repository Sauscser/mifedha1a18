import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';

type Props = {
  visible: boolean;
  date: Date;
  minimumDate?: Date;
  maximumDate?: Date;
  cancelLabel?: string;
  applyLabel?: string;
  onSelect: (date: Date) => void;
  onClose: () => void;
};

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const sameDay = (left: Date, right: Date) =>
  left.getFullYear() === right.getFullYear()
  && left.getMonth() === right.getMonth()
  && left.getDate() === right.getDate();

const CalendarPicker = ({
  visible,
  date,
  minimumDate,
  maximumDate,
  cancelLabel = 'Cancel',
  applyLabel = 'Apply date',
  onSelect,
  onClose,
}: Props) => {
  const [selectedDate, setSelectedDate] = useState(startOfDay(date));
  const [displayMonth, setDisplayMonth] = useState(new Date(date.getFullYear(), date.getMonth(), 1));

  useEffect(() => {
    if (visible) {
      setSelectedDate(startOfDay(date));
      setDisplayMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  }, [date, visible]);

  const days = useMemo(() => {
    const firstWeekday = new Date(displayMonth.getFullYear(), displayMonth.getMonth(), 1).getDay();
    const daysInMonth = new Date(displayMonth.getFullYear(), displayMonth.getMonth() + 1, 0).getDate();
    return [
      ...Array.from({ length: firstWeekday }, () => null),
      ...Array.from({ length: daysInMonth }, (_, index) =>
        new Date(displayMonth.getFullYear(), displayMonth.getMonth(), index + 1)
      ),
    ];
  }, [displayMonth]);

  const min = minimumDate ? startOfDay(minimumDate) : null;
  const max = maximumDate ? startOfDay(maximumDate) : null;
  const selectedDateOutOfRange = Boolean((min && selectedDate < min) || (max && selectedDate > max));
  const canGoPrevious = !min
    || new Date(displayMonth.getFullYear(), displayMonth.getMonth() - 1, 1)
      >= new Date(min.getFullYear(), min.getMonth(), 1);
  const canGoNext = !max
    || new Date(displayMonth.getFullYear(), displayMonth.getMonth() + 1, 1)
      <= new Date(max.getFullYear(), max.getMonth(), 1);
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    new Date(2024, 0, 7 + index).toLocaleDateString(undefined, { weekday: 'short' })
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: 'rgba(16, 36, 44, 0.48)', padding: 20 }}>
        <View style={{ width: '100%', maxWidth: 380, alignSelf: 'center', padding: 20, borderRadius: 16, backgroundColor: '#fff' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              disabled={!canGoPrevious}
              onPress={() => setDisplayMonth(current => new Date(current.getFullYear(), current.getMonth() - 1, 1))}
              style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: canGoPrevious ? '#edf4f5' : '#f5f7f8' }}
            >
              <Text style={{ color: canGoPrevious ? '#147c83' : '#a9b5b8', fontSize: 22 }}>‹</Text>
            </TouchableOpacity>
            <Text style={{ color: '#193b40', fontSize: 17, fontWeight: '800' }}>
              {displayMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Next month"
              disabled={!canGoNext}
              onPress={() => setDisplayMonth(current => new Date(current.getFullYear(), current.getMonth() + 1, 1))}
              style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: canGoNext ? '#edf4f5' : '#f5f7f8' }}
            >
              <Text style={{ color: canGoNext ? '#147c83' : '#a9b5b8', fontSize: 22 }}>›</Text>
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', marginTop: 16 }}>
            {weekdays.map((weekday, index) => (
              <View key={`${weekday}-${index}`} style={{ flex: 1, alignItems: 'center', paddingVertical: 8 }}>
                <Text style={{ color: '#71868a', fontSize: 12, fontWeight: '700' }}>{weekday}</Text>
              </View>
            ))}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {days.map((day, index) => {
              if (!day) return <View key={`empty-${index}`} style={{ width: '14.2857%', height: 42 }} />;
              const disabled = Boolean((min && day < min) || (max && day > max));
              const selected = sameDay(day, selectedDate);
              return (
                <TouchableOpacity
                  key={day.toISOString()}
                  accessibilityRole="button"
                  accessibilityLabel={day.toLocaleDateString()}
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  onPress={() => setSelectedDate(day)}
                  style={{
                    width: '14.2857%',
                    height: 42,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 21,
                    backgroundColor: selected ? '#147c83' : 'transparent',
                  }}
                >
                  <Text style={{ color: disabled ? '#c1cacc' : selected ? '#fff' : '#344955', fontWeight: selected ? '800' : '500' }}>
                    {day.getDate()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onClose}
              style={{ paddingVertical: 11, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#edf2f3' }}
            >
              <Text style={{ color: '#344955', fontWeight: '700' }}>{cancelLabel}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ disabled: selectedDateOutOfRange }}
              disabled={selectedDateOutOfRange}
              onPress={() => onSelect(selectedDate)}
              style={{ paddingVertical: 11, paddingHorizontal: 16, borderRadius: 8, backgroundColor: selectedDateOutOfRange ? '#a9b5b8' : '#147c83' }}
            >
              <Text style={{ color: '#fff', fontWeight: '800' }}>{applyLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default CalendarPicker;
