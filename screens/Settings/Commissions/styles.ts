import { StyleSheet } from 'react-native';
const styles = StyleSheet.create({
  image: {
    width: '100%',
    height: "100%",
    resizeMode: 'cover',
    justifyContent: 'center',
    alignItems: 'center'
  },
  scrollVw: {
    width: '100%',
    height: "100%",
    resizeMode: 'cover',
    justifyContent: 'center',
    marginTop: "2%"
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
    borderRadius: 5,
    marginTop: "5%",
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'column'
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
    minHeight: 48,
    borderRadius: 30,
    marginHorizontal: 10,
    width: 'auto',
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: "5%",
    marginBottom: 24
  },
  sendLoanButtonText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#ffffff'
  },
  sendLoanView2: {
    backgroundColor: '#f1f5f9',
    marginHorizontal: 10,
    width: 'auto',
    alignSelf: 'stretch',
    minHeight: 80,
    borderRadius: 20,
    marginTop: "5%",
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'column',
    padding: "1%"
  },
  sendLoanInput2: {
    backgroundColor: 'white',
    marginHorizontal: 15,
    width: 'auto',
    alignSelf: 'stretch',
    minHeight: 44,
    borderRadius: 10,
    marginTop: "2%",
    justifyContent: 'center',
    alignItems: 'center'
  },
  sendLoanView: {
    backgroundColor: '#f1f5f9',
    marginHorizontal: 10,
    width: 'auto',
    alignSelf: 'stretch',
    minHeight: 80,
    borderRadius: 20,
    marginTop: "5%",
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'column',
    padding: "1%"
  },
  sendLoanInput: {
    backgroundColor: 'white',
    marginHorizontal: 15,
    width: 'auto',
    alignSelf: 'stretch',
    minHeight: 44,
    borderRadius: 10,
    marginTop: "2%",
    justifyContent: 'center',
    alignItems: 'center'
  }
});
export default styles;