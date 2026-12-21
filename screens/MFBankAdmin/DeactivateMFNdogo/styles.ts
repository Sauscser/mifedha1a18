import { StyleSheet } from 'react-native';
const styles = StyleSheet.create({
  image: {
    width: '100%',
    flex: 1,
    resizeMode: 'cover',
    justifyContent: 'center'
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'black'
  },
  loanTitleView: {
    backgroundColor: 'white',
    marginHorizontal: 10,
    width: 'auto',
    alignSelf: 'stretch',
    height: 40,
    borderRadius: 5,
    marginTop: 30,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'column',
    top: 10
  },
  sendLoanView: {
    backgroundColor: '#f1f5f9',
    marginHorizontal: 10,
    width: 'auto',
    alignSelf: 'stretch',
    height: 90,
    borderRadius: 20,
    marginTop: 30,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'column',
    marginBottom: 20
  },
  sendLoanText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#344955',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 30
  },
  sendLoanButton: {
    backgroundColor: '#147c83',
    height: 45,
    borderRadius: 30,
    marginHorizontal: 10,
    width: 'auto',
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 30,
    marginBottom: 24,
  },
  sendLoanButtonText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff'
  },
  sendLoanInput: {
    backgroundColor: 'white',
    width: '96%',
    height: 45,
    borderRadius: 10,
    marginTop: 15,
    justifyContent: 'center',
    alignItems: 'center'
  },
  loanSpecificationsTextInput: {
    backgroundColor: 'white',
    width: '96%',
    height: 200,
    borderRadius: 10,
    marginTop: 15,
    justifyContent: 'center',
    alignItems: 'center'
  },
  loanSpecificationView: {
    backgroundColor: '#f1f5f9',
    marginHorizontal: 10,
    width: 'auto',
    alignSelf: 'stretch',
    height: 250,
    borderRadius: 20,
    marginTop: 30,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'column',
    marginBottom: 20
  }
});
export default styles;