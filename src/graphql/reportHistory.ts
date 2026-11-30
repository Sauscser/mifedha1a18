export const recordBusinessPerformanceReportView = /* GraphQL */ `
  mutation RecordBusinessPerformanceReportView(
    $input: CreateBusinessPerformanceReportViewInput!
  ) {
    recordBusinessPerformanceReportView(input: $input) {
      id
      viewKey
      businessName
      fromDate
      toDate
      viewedAt
    }
  }
`;

export const myBusinessPerformanceReportViews = /* GraphQL */ `
  query MyBusinessPerformanceReportViews($limit: Int, $nextToken: String) {
    myBusinessPerformanceReportViews(limit: $limit, nextToken: $nextToken) {
      items {
        id
        viewKey
        businessName
        fromDate
        toDate
        viewedAt
      }
      nextToken
    }
  }
`;

export const deleteBusinessPerformanceReportView = /* GraphQL */ `
  mutation DeleteBusinessPerformanceReportView($id: ID!, $viewKey: String!) {
    deleteBusinessPerformanceReportView(id: $id, viewKey: $viewKey)
  }
`;
