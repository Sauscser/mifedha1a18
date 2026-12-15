// @ts-nocheck
import React, { useEffect, useState, useRef } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Alert, ActivityIndicator, StyleSheet, Image, Animated, Easing } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { getCurrentUser, fetchUserAttributes } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/api';
import { uploadData, getUrl } from 'aws-amplify/storage';
import { createAveragePrices, createSokoAd, updateBizna } from '../../../src/graphql/mutations';
import { getSMAccount, getBizna, listPersonels, listAveragePrices } from '../../../src/graphql/queries';
import { useRoute } from '@react-navigation/native';
import { useExchange } from '../../../src/contexts/ExchangeContext';
import { formatAmountSync, getExRatesForNationality } from '../../../src/utils/exchange';
import { nationalityToCode } from '../../../src/utils/nationalityToCode';
import { convertForeignToKsh } from '../../../src/utils/exchange';

const client = generateClient();
const MAX_IMAGE_SIZE_MB = 5;
const MAX_SEQUENCE_ALLOCATION_ATTEMPTS = 20;

const getGraphqlErrorText = (error: any) => {
  const errors = Array.isArray(error?.errors) ? error.errors : [];
  return [
    error?.message,
    error?.errorType,
    error?.name,
    ...errors.flatMap((item: any) => [item?.message, item?.errorType, item?.extensions?.code]),
  ].filter(Boolean).join(' ');
};

const isConditionalConflict = (error: any) => (
  /ConditionalCheckFailedException|conditional request failed|condition.*failed|ConflictUnhandled|ConflictError|already exists|duplicate/i.test(getGraphqlErrorText(error))
);

const loadBiznaByKey = async (businessKey: string) => {
  const result: any = await client.graphql({
    query: getBizna,
    variables: { BusKntct: businessKey },
  });
  if (result?.errors?.length) {
    throw new Error(result.errors.map((error: any) => error.message).filter(Boolean).join('; '));
  }
  const business = result?.data?.getBizna;
  if (!business?.BusKntct) throw new Error('Business account was not found while reserving an item ID.');
  return business;
};

const reserveNextSokoAdSequence = async (initialBusiness: any) => {
  let business = initialBusiness;
  for (let attempt = 0; attempt < MAX_SEQUENCE_ALLOCATION_ATTEMPTS; attempt += 1) {
    const businessKey = business?.BusKntct;
    if (!businessKey) {
      if (__DEV__) {
        console.log('[ItemAd] Cannot reserve item ID: business account key is missing', {
          businessValueType: typeof business,
          hasBusinessObject: Boolean(business && typeof business === 'object'),
        });
      }
      throw new Error('Business account is required to reserve an item ID.');
    }
    const currentValue = business.sokoAdSequence;
    const currentSequence = currentValue == null ? 0 : Number(currentValue);
    if (__DEV__) {
      console.log('[ItemAd] Reserving item ID sequence', {
        hasBusinessAccount: true,
        currentSequence,
        attempt: attempt + 1,
      });
    }
    if (!Number.isSafeInteger(currentSequence) || currentSequence < 0 || currentSequence >= 2147483647) {
      throw new Error('The business item ID sequence is invalid or exhausted.');
    }
    const nextSequence = currentSequence + 1;
    const condition = currentValue == null
      ? { sokoAdSequence: { attributeExists: false } }
      : { sokoAdSequence: { eq: currentSequence } };

    try {
      const updateResult: any = await client.graphql({
        query: updateBizna,
        variables: {
          input: { BusKntct: businessKey, sokoAdSequence: nextSequence },
          condition,
        },
      });
      if (updateResult?.errors?.length) {
        if (!isConditionalConflict(updateResult)) {
          throw new Error(updateResult.errors.map((error: any) => error.message).filter(Boolean).join('; '));
        }
      } else if (Number(updateResult?.data?.updateBizna?.sokoAdSequence) === nextSequence) {
        return nextSequence;
      } else {
        throw new Error('Business item ID sequence update returned no confirmation.');
      }
    } catch (error) {
      if (!isConditionalConflict(error)) throw error;
    }

    business = await loadBiznaByKey(businessKey);
  }

  throw new Error('Could not reserve a unique item number because of repeated concurrent updates.');
};

const createSokoAdWithBusinessId = async (initialBusiness: any, adInput: Record<string, any>) => {
  let business = initialBusiness;
  for (let attempt = 0; attempt < MAX_SEQUENCE_ALLOCATION_ATTEMPTS; attempt += 1) {
    const sequence = await reserveNextSokoAdSequence(business);
    const id = `${sequence}-${business.BusKntct}`;
    if (__DEV__) {
      console.log('[ItemAd] Creating SokoAd with reserved item ID', {
        sequence,
        hasBusinessAccount: Boolean(business?.BusKntct),
      });
    }
    try {
      const createResult: any = await client.graphql({
        query: createSokoAd,
        variables: { input: { ...adInput, id } },
      });
      if (createResult?.errors?.length) {
        if (isConditionalConflict(createResult)) {
          business = await loadBiznaByKey(business.BusKntct);
          continue;
        }
        throw new Error(createResult.errors.map((error: any) => error.message).filter(Boolean).join('; '));
      }
      if (!createResult?.data?.createSokoAd?.id) throw new Error('SokoAd creation returned no created record.');
      return createResult.data.createSokoAd;
    } catch (error) {
      if (isConditionalConflict(error)) {
        business = await loadBiznaByKey(business.BusKntct);
        continue;
      }
      throw error;
    }
  }

  throw new Error('Could not create an item after repeated ID conflicts.');
};

const formatAndValidateUrl = url => {
  if (!url) return '';
  let formatted = url.trim();
  if (!/^https?:\/\//i.test(formatted)) {
    formatted = 'https://' + formatted;
  }
  try {
    const parsed = new URL(formatted);
    const hostname = parsed.hostname;
    const hasDot = hostname.includes('.');
    const notLocalhost = hostname.toLowerCase() !== 'localhost';
    if (!hasDot || !notLocalhost) return null;
    return formatted;
  } catch {
    return null;
  }
};
import { translations } from './translation';
import { useTranslation } from 'react-i18next';
const CreateBiz = () => {
  const { i18n } = useTranslation();
  const t = translations[i18n.language] || translations.en;
  const [formData, setFormData] = useState({
    itemName: '',
    itemTown: '',
    itemDesc: '',
    itemPrice: '',
    brandName: '',
    businessType: '',
    itemUnit: '',
    unitQuantity: '',
    bizPassword: '',
    ItemCode: '',
    itemSpecifications: '',
    purchaseType: 'PayFull'
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [itemPhotoKey, setItemPhotoKey] = useState(null);
  const [itemPhotoUri, setItemPhotoUri] = useState(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [businessOwnerNationality, setBusinessOwnerNationality] = useState<string | null>(null);
  const route = useRoute();
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const [isUrlValid, setIsUrlValid] = useState(false);
  const { nationality, ratesMap } = useExchange();
  const updateForm = (key, value) => {
    setFormData(prev => ({
      ...prev,
      [key]: value
    }));
    if (key === 'itemTown') {
      const check = formatAndValidateUrl(value);
      setIsUrlValid(check !== null);
    }
  };
  useEffect(() => {
    requestLocationPermission();
    fetchBusinessOwnerNationality();
  }, []);

  const fetchBusinessOwnerNationality = async () => {
    try {
      const bizRes = await client.graphql({
        query: getBizna,
        variables: {
          BusKntct: route.params.BusinessRegNo
        }
      });
      const business = bizRes?.data?.getBizna;
      if (business?.email) {
        const smRes: any = await client.graphql({
          query: getSMAccount,
          variables: {
            awsemail: business.email
          }
        });
        const ownerNat = smRes?.data?.getSMAccount?.nationality || null;
        setBusinessOwnerNationality(ownerNat);
        if (__DEV__) {
          console.log('[ItemAd] Business owner currency loaded', {
            hasNationality: Boolean(ownerNat),
          });
        }
      }
    } catch (e) {
      console.warn('⚠️ Could not fetch business owner nationality:', e);
    }
  };
  useEffect(() => {
    let animation: any;
    if (isUrlValid) {
      animation = Animated.loop(Animated.sequence([Animated.timing(pulseAnim, {
        toValue: 1.2,
        duration: 500,
        useNativeDriver: true,
        easing: Easing.ease
      }), Animated.timing(pulseAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
        easing: Easing.ease
      })]));
      animation.start();
    } else {
      pulseAnim.setValue(1);
      if (animation) animation.stop();
    }
    return () => {
      if (animation) animation.stop();
    };
  }, [isUrlValid]);
  const handleUrlChange = v => {
    updateForm('itemTown', v);
    const validUrl = formatAndValidateUrl(v);
    setIsUrlValid(validUrl !== null && validUrl !== '');
  };
  const requestLocationPermission = async () => {
    const {
      status
    } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t.permissionDenied, t.locationRequired);
    }
  };
  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      aspect: [4, 3],
      quality: 1
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      let uploadStage = 'image processing';
      try {
        const manipResult = await ImageManipulator.manipulateAsync(result.assets[0].uri, [{ resize: { width: 800 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG });
        const response = await fetch(manipResult.uri);
        const blob = await response.blob();
        const imageSizeMB = blob.size / (1024 * 1024);
        if (imageSizeMB > MAX_IMAGE_SIZE_MB) {
          Alert.alert(t.imageTooLarge, `Image is ${imageSizeMB.toFixed(2)}MB.`);
          return;
        }
        const filename = `${Date.now()}_item.jpg`;
        uploadStage = 'S3 upload';
        await uploadData({ key: filename, data: blob, options: { contentType: 'image/jpeg' } }).result;
        setItemPhotoKey(filename); // Only set key, HomeScrn-style effect will fetch S3 URL
        Alert.alert(t.success, t.imageUploaded);
      } catch (err) {
        const errorDetails = err && typeof err === 'object' ? err : undefined;
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error('Item image upload failed:', {
          stage: uploadStage,
          name: errorDetails?.name,
          message: errorMessage,
          code: errorDetails?.code,
          metadata: errorDetails?.$metadata
        }, err);
        const message = __DEV__ ? `${t.imageUploadFailed}\n${uploadStage}: ${errorMessage}` : t.imageUploadFailed;
        Alert.alert(t.error, message);
      }
    }
  };

  // HomeScrn-style: fetch S3 signed URL when itemPhotoKey changes
  const loadItemPhoto = async (photoKey) => {
    setPhotoLoading(true);
    try {
      if (photoKey && photoKey !== 'None') {
        const signedUrl = await getUrl({ key: photoKey });
        const photoUrl = signedUrl.url.toString();
        setItemPhotoUri(photoUrl);
      } else {
        setItemPhotoUri(null);
      }
    } catch (photoErr) {
      console.log('Error fetching item photo URL:', photoErr);
      setItemPhotoUri(null);
    } finally {
      setPhotoLoading(false);
    }
  };

  useEffect(() => {
    if (itemPhotoKey) {
      loadItemPhoto(itemPhotoKey);
    } else {
      setItemPhotoUri(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemPhotoKey]);
  const clearForm = () => {
    setFormData({
      itemName: '',
      itemTown: '',
      itemDesc: '',
      itemPrice: '',
      brandName: '',
      businessType: '',
      itemUnit: '',
      unitQuantity: '',
      bizPassword: '',
      ItemCode: '',
      itemSpecifications: ''
    });
    setItemPhotoKey(null);
    setItemPhotoUri(null);
    setIsUrlValid(false);
  };
  const handleAdCreation = async () => {
    if (isLoading) return;
    setIsLoading(true);
    const {
      itemName,
      itemTown,
      itemDesc,
      itemPrice,
      brandName,
      itemUnit,
      unitQuantity,
      bizPassword,
      ItemCode,
      itemSpecifications
    } = formData;
    const formattedUrl = formatAndValidateUrl(itemTown);
    if (formattedUrl === null) {
      Alert.alert(t.invalidUrl, t.enterValidLink);
      setIsLoading(false);
      return;
    }
    const enteredPrice = Number.parseFloat(itemPrice);
    if (__DEV__) {
      console.log('[ItemAd] Price conversion input', {
        enteredPrice,
        hasNationality: Boolean(businessOwnerNationality),
      });
    }
    if (!Number.isFinite(enteredPrice) || enteredPrice <= 0) {
      Alert.alert(t.error, t.enterValidPrice);
      setIsLoading(false);
      return;
    }
    // Convert user-entered price to the CHF base currency used for backend amounts.
    const priceInChf = await convertForeignToKsh(enteredPrice, businessOwnerNationality);
    if (__DEV__) {
      console.log('[ItemAd] Price conversion output', {
        priceInChf,
        isFinite: Number.isFinite(priceInChf),
      });
    }
    if (!Number.isFinite(priceInChf) || priceInChf <= 0) {
      Alert.alert(t.error, t.enterValidPrice);
      setIsLoading(false);
      return;
    }
    try {
      const user = await getCurrentUser();
      const attributes = await fetchUserAttributes();
      const userEmail = attributes.email;
      const accRes = await client.graphql({
        query: getSMAccount,
        variables: {
          awsemail: userEmail
        }
      });
      const account = accRes?.data?.getSMAccount;
      if (!account || bizPassword !== account.pw) {
        Alert.alert(t.error, t.incorrectPassword);
        return;
      }
      const bizRes = await client.graphql({
        query: getBizna,
        variables: {
          BusKntct: route.params.BusinessRegNo
        }
      });
      const business = bizRes?.data?.getBizna;
      const personnelRes = await client.graphql({
        query: listPersonels,
        variables: {
          filter: {
            phoneKontact: {
              eq: userEmail
            },
            BusinessRegNo: {
              eq: route.params.BusinessRegNo
            }
          }
        }
      });
      if (!personnelRes?.data?.listPersonels?.items?.length) {
        Alert.alert(t.accessDenied, t.notStaff);
        return;
      }
      if (!business?.BusKntct) {
        throw new Error('Business account was not found for the item ad.');
      }
      if (__DEV__) {
        console.log('[ItemAd] Business loaded for item creation', {
          hasBusinessAccount: true,
          hasSequence: business.sokoAdSequence != null,
        });
      }
      const createdAd = await createSokoAdWithBusinessId(business, {
        sokokntct: business.BusKntct,
        sokotown: formattedUrl,
        sokolnprcntg: 1,
        sokolpymntperiod: 1,
        sokodesc: itemDesc,
        sokoname: itemName || '',
        itemSpecifications: itemSpecifications || '',
        itemCodeBar: ItemCode,
        itemPhoto: itemPhotoKey,
        // Keep the backend price in CHF; format user-facing amounts in the signed-in user's currency.
        sokoprice: priceInChf,
        latitude: business.latitude,
        longitude: business.longitude,
        itemBrand: brandName || '',
        bizContact: business.bizContact,
        bizName: business.busName,
        businessType: business.businessType,
        itemUnit: itemUnit,
        unitQuantity: parseFloat(unitQuantity),
        owner: user.userId,
        Nationality: businessOwnerNationality,
        purchaseType: formData.purchaseType
      });
      const itemExistence = await client.graphql({
        query: listAveragePrices,
        variables: {
          filter: {
            itemName: {
              eq: itemName
            },
            itemBrand: {
              eq: brandName
            },
            itemSpecs: {
              eq: itemSpecifications
            },
            Nationality:{
              eq: businessOwnerNationality
            },
          }
        }
      });
      if (!itemExistence?.data?.listAveragePrices?.items?.length) {
        await client.graphql({
          query: createAveragePrices,
          variables: {
            input: {
              itemName,
              itemBrand: brandName,
              itemSpecs: itemSpecifications,
              itemPrice: priceInChf.toFixed(2),
              Nationality: businessOwnerNationality
            }
          }
        });
      }
      const signedInNationality = typeof nationality === 'string'
        ? nationality
        : nationality && typeof nationality === 'object' && 'nationality' in nationality
          ? (nationality as any).nationality
          : account.nationality;
      const userCurrencyCode = nationalityToCode(signedInNationality);
      let priceInUserCurrency: string;
      const userRate = userCurrencyCode ? ratesMap?.[userCurrencyCode] : null;
      if (userCurrencyCode && userRate) {
        priceInUserCurrency = formatAmountSync(priceInChf, userCurrencyCode, ratesMap);
      } else if (signedInNationality) {
        const fetchedRate = await getExRatesForNationality(signedInNationality);
        const buyingPrice = Number(fetchedRate?.buyingPrice);
        if (Number.isFinite(buyingPrice) && buyingPrice > 0) {
          priceInUserCurrency = `${fetchedRate?.symbol || userCurrencyCode || ''} ${(priceInChf * buyingPrice).toFixed(2)}`;
        } else {
          console.error('Item ad was created, but the signed-in user currency rate is unavailable:', signedInNationality);
          priceInUserCurrency = t.userCurrencyUnavailable || 'Unavailable (exchange rate unavailable)';
        }
      } else {
        console.error('Item ad was created, but the signed-in user currency is unavailable.');
        priceInUserCurrency = t.userCurrencyUnavailable || 'Unavailable (exchange rate unavailable)';
      }

      Alert.alert(t.success, `${t.itemAdvertised}\n\n${t.itemIdLabel}: ${createdAd.id}\n\nPrice: ${priceInUserCurrency}`);
      clearForm();
    } catch (err) {
      console.error(err);
      Alert.alert(t.error, t.failedToCreateAd);
    } finally {
      setIsLoading(false);
    }
  };
  return <LinearGradient colors={['#e58d29', '#2c5364']} style={{
    flex: 1
  }}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>{t.advertiseNewItem}</Text>

        <InputField label={t.itemNameLabel} value={formData.itemName} onChange={v => updateForm('itemName', v)} />
        <InputField label={t.brandLabel} value={formData.brandName} onChange={v => updateForm('brandName', v)} />
        {businessOwnerNationality ? (
          <InputField
            label={`${t.itemPriceLabel} (${ratesMap?.[nationalityToCode(businessOwnerNationality)]?.symbol || 'Ksh'})`}
            value={formData.itemPrice}
            onChange={v => updateForm('itemPrice', v)}
            keyboardType="numeric"
            placeholder={ratesMap?.[nationalityToCode(businessOwnerNationality)]?.symbol ? `${ratesMap[nationalityToCode(businessOwnerNationality)].symbol} 0.00` : 'Ksh 0.00'}
          />
        ) : (
          <InputField label={t.itemPriceLoading} value={formData.itemPrice} onChange={v => updateForm('itemPrice', v)} keyboardType="numeric" />
        )}
        <InputField label={t.unitLabel} value={formData.itemUnit} onChange={v => updateForm('itemUnit', v)} />
        <InputField label={t.quantityLabel} value={formData.unitQuantity} onChange={v => updateForm('unitQuantity', v)} keyboardType="numeric" />
        <InputField label={t.serialLabel} value={formData.ItemCode} onChange={v => updateForm('ItemCode', v)} />
        <View style={styles.purchaseTypeContainer}>
          <Text style={styles.label}>{t.purchaseTypeLabel}</Text>
          <View style={styles.purchaseTypeRow}>
            {['PayFull', 'PartialPay'].map(type => (
              <TouchableOpacity
                key={type}
                style={[
                  styles.purchaseTypeOption,
                  formData.purchaseType === type && styles.purchaseTypeOptionActive
                ]}
                onPress={() => updateForm('purchaseType', type)}
              >
                <Text style={[
                  styles.purchaseTypeText,
                  formData.purchaseType === type && styles.purchaseTypeTextActive
                ]}>{type}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        <InputField label={t.specificationsLabel} value={formData.itemSpecifications} onChange={v => updateForm('itemSpecifications', v)} multiline height={80} />
        {/* URL with pulsing valid icon */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>{t.adVideoUrlLabel}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TextInput style={[styles.input, { flex: 1 }]} value={formData.itemTown} onChangeText={handleUrlChange} placeholder={t.adVideoUrlPlaceholder} />
            {isUrlValid && (
              <Animated.View style={{ transform: [{ scale: pulseAnim }], marginLeft: 8 }}>
                <Ionicons name="checkmark-circle" size={24} color="limegreen" />
              </Animated.View>
            )}
          </View>
        </View>


        <InputField label={t.itemDescLabel} value={formData.itemDesc} onChange={v => updateForm('itemDesc', v)} multiline height={100} />

        <View style={{
        flexDirection: 'row',
        justifyContent: 'space-between'
      }}>
          <TouchableOpacity onPress={pickImage} style={[styles.button, { flex: 1, marginRight: 10 }]}> 
              <Text style={styles.buttonText}>{t.attachPhotoButton}</Text>
            </TouchableOpacity>

        </View>

        <View style={{ width: '100%', height: 200, marginTop: 10, borderRadius: 10, overflow: 'hidden', backgroundColor: '#eee', alignItems: 'center', justifyContent: 'center' }}>
          {photoLoading ? (
            <ActivityIndicator size="large" color="#f5a623" />
          ) : itemPhotoUri ? (
            <Image
              source={{ uri: itemPhotoUri }}
              style={styles.imagePreview}
              onError={() => setItemPhotoUri(null)}
            />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="image" size={80} color="#bbb" />
            </View>
          )}
        </View>

        <View style={styles.passwordContainer}>
          <TextInput placeholder={t.userPasswordPlaceholder} style={styles.passwordInput} value={formData.bizPassword} onChangeText={v => updateForm('bizPassword', v)} secureTextEntry={!isPasswordVisible} placeholderTextColor="#ccc" />
          <TouchableOpacity onPress={() => setIsPasswordVisible(!isPasswordVisible)}>
            <Ionicons name={isPasswordVisible ? 'eye' : 'eye-off'} size={24} color="gray" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.button} onPress={handleAdCreation}>
          <Text style={styles.buttonText}>{t.clickToAddButton}</Text>
          {isLoading && <ActivityIndicator color="#fff" style={{ marginTop: 10 }} />}
        </TouchableOpacity>
      </ScrollView>
    </LinearGradient>;
};
const InputField = ({
  label,
  value,
  onChange,
  ...props
}) => (
  <View style={styles.inputContainer}>
    <Text style={styles.label}>{label}</Text>
    <TextInput style={[styles.input, props.multiline && { height: props.height || 100 }]} value={value} onChangeText={onChange} {...props} />
  </View>
);
const styles = StyleSheet.create({
  container: {
    padding: 20
  },
  title: {
    fontSize: 22,
    color: '#fff',
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center'
  },
  inputContainer: {
    marginBottom: 15
  },
  label: {
    color: '#ccc',
    marginBottom: 5,
    fontSize: 14
  },
  input: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#333'
  },
  button: {
    marginTop: 20,
    backgroundColor: '#f5a623',
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center'
  },
  buttonText: {
    color: '#1b1b1b',
    fontWeight: 'bold',
    fontSize: 16
  },
  imagePreview: {
    width: '100%',
    height: 200,
    marginTop: 10,
    borderRadius: 10,
    resizeMode: 'cover'
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 8,
    marginTop: 20,
    marginBottom: 10,
    height: 50,
    paddingHorizontal: 10
  },
  purchaseTypeContainer: {
    marginBottom: 15
  },
  purchaseTypeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  purchaseTypeOption: {
    flex: 1,
    paddingVertical: 12,
    marginRight: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ccc',
    backgroundColor: '#fff',
    alignItems: 'center'
  },
  purchaseTypeOptionActive: {
    borderColor: '#2c5364',
    backgroundColor: '#2c5364'
  },
  purchaseTypeText: {
    color: '#333',
    fontWeight: '600'
  },
  purchaseTypeTextActive: {
    color: '#fff'
  },
  passwordInput: {
    flex: 1,
    padding: 12
  }
});
export default CreateBiz;