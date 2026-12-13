export const recordBusinessPerformanceReportView = /* GraphQL */ `
  mutation RecordBusinessPerformanceReportView(
    $input: CreateBusinessPerformanceReportViewInput!
  ) {
    createBusinessPerformanceReportView(input: $input) {
      id
      viewKey
      businessName
      fromDate
      toDate
      viewedAt
    }
  }
`;

export const deleteBusinessPerformanceReportView = /* GraphQL */ `
  mutation DeleteBusinessPerformanceReportView($id: ID!) {
    deleteBusinessPerformanceReportView(input: { id: $id }) {
      id
    }
  }
`;
