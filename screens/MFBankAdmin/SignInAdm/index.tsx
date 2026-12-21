import React, { useEffect, useState } from 'react';
import { createCompany } from '../../../src/graphql/mutations';
import { getBankAdmin, getCompany, getMiFedhaBankAdmin } from '../../../src/graphql/queries';
import { useNavigation } from '@react-navigation/native';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Alert } from 'react-native';
import styles from './styles';
import MFBankAdmin from "../../../screens/MFBankAdmin";

import { getCurrentUser, fetchUserAttributes } from "aws-amplify/auth";
import { generateClient } from "aws-amplify/api";
const client = generateClient();
const AdminSignIn = props => {
  const navigation = useNavigation();
  const [AdmnId, setAdminId] = useState("");
  const [AdminPW, setAdminPW] = useState("");
  const [ownr, setownr] = useState(null);
 
  
  const moveToAdminHm = () => {
  navigation.navigate("MFBankAdmin");
};



  const GoHome = () => {
    navigation.navigate('Homes');
  };

  
  const fetchUser = async () => {
    const userInfo = await getCurrentUser();
    setownr(userInfo.userId);
  };
  useEffect(() => {
    fetchUser();
  }, []);
  const fetchAdmnDts = async () => {
    try {
      const AdminDtls: any = await client.graphql({
        query: getMiFedhaBankAdmin,
        variables: {
          nationalid: AdmnId
        }
      });
      const pw1s = AdminDtls.data.getMiFedhaBankAdmin.pw;
      const owners = AdminDtls.data.getMiFedhaBankAdmin.owner;
      if (ownr !== owners) {
        Alert.alert("This is not your Admin account");
      } else if (AdminPW !== pw1s) {
        Alert.alert("Wrong credentials; access denied");
      } else {
        moveToAdminHm();
      }
    } catch (e) {
      if (e) console.log(e);
      if (e) {
        Alert.alert("Either you dont have Admin Ac or check your internet");
        return;
      }
    }
    setAdminId("");
    setAdminPW("");
  };
  useEffect(() => {
    const admId = AdmnId;
    if (!admId && admId !== "") {
      setAdminId("");
      return;
    }
    setAdminId(admId);
  }, [AdmnId]);
  useEffect(() => {
    const pws = AdminPW;
    if (!pws && pws !== "") {
      setAdminPW("");
      return;
    }
    setAdminPW(pws);
  }, [AdminPW]);
  return <View>
              <View style={styles.image}>
                <ScrollView keyboardShouldPersistTaps="handled">
                  <TouchableOpacity onPress={GoHome} style={styles.loanTitleView}>
                    <Text style={styles.title}>Go Home</Text>
                  </TouchableOpacity>
        
                  <View style={styles.sendLoanView}>
                    <TextInput value={AdmnId} onChangeText={setAdminId} style={styles.sendLoanInput} editable={true}></TextInput>
                    <Text style={styles.sendLoanText}>Admin Id</Text>
                  </View>
        
                  <View style={styles.sendLoanView}>
                    <TextInput value={AdminPW} onChangeText={setAdminPW} secureTextEntry={true} style={styles.sendLoanInput} editable={true}></TextInput>
                    <Text style={styles.sendLoanText}>Pass Word</Text>
                  </View>
        
                  <TouchableOpacity onPress={fetchAdmnDts} style={styles.sendLoanButton}>
                    <Text style={styles.sendLoanButtonText}>
                      Click to Sign In
                    </Text>
                  </TouchableOpacity>
                </ScrollView>
              </View>
            </View>;
};
export default AdminSignIn;