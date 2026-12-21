export const listIntelliSokoSessions = /* GraphQL */ `
  query ListIntelliSokoSessions(
    $filter: ModelIntelliSokoSessionFilterInput
    $limit: Int
    $nextToken: String
  ) {
    listIntelliSokoSessions(
      filter: $filter
      limit: $limit
      nextToken: $nextToken
    ) {
      items {
        id
        ownerSub
        businessAccount
        organizationId
        businessName
        name
        periodStart
        periodEnd
        goal
        status
        hiddenFromHistory
        sharedCostAllocationMethod
        sharedCost
        targetProfit
        maximumLoss
        maximumWaste
        createdAt
        updatedAt
        __typename
      }
      nextToken
      __typename
    }
  }
`;

export const listIntelliSokoBatches = /* GraphQL */ `
  query ListIntelliSokoBatches(
    $filter: ModelIntelliSokoBatchFilterInput
    $limit: Int
    $nextToken: String
  ) {
    listIntelliSokoBatches(
      filter: $filter
      limit: $limit
      nextToken: $nextToken
    ) {
      items {
        id
        ownerSub
        sessionId
        adId
        businessAccount
        name
        category
        itemCode
        quantityAcquired
        stockRecordedAt
        quantitySold
        quantityRemaining
        quantityDamaged
        quantityWasted
        unitCost
        transportCost
        marketFees
        otherDirectCost
        minimumPrice
        currentPrice
        targetPrice
        currency
        marketLatitude
        marketLongitude
        saleDeadline
        status
        createdAt
        updatedAt
        __typename
      }
      nextToken
      __typename
    }
  }
`;

export const listIntelliSokoSaleEvents = /* GraphQL */ `
  query ListIntelliSokoSaleEvents(
    $filter: ModelIntelliSokoSaleEventFilterInput
    $limit: Int
    $nextToken: String
  ) {
    listIntelliSokoSaleEvents(
      filter: $filter
      limit: $limit
      nextToken: $nextToken
    ) {
      items {
        id
        ownerSub
        sessionId
        batchId
        adId
        businessAccount
        itemName
        quantity
        unitPrice
        grossAmount
        feesAndDiscounts
        netAmount
        currency
        source
        sourceReference
        paymentMethod
        paymentStatus
        occurredAt
        recordedAt
        latitude
        longitude
        matchingStatus
        matchingConfidence
        reconciliationStatus
        idempotencyKey
        createdAt
        updatedAt
        __typename
      }
      nextToken
      __typename
    }
  }
`;

export const listIntelliSokoRecommendations = /* GraphQL */ `
  query ListIntelliSokoRecommendations(
    $filter: ModelIntelliSokoRecommendationFilterInput
    $limit: Int
    $nextToken: String
  ) {
    listIntelliSokoRecommendations(
      filter: $filter
      limit: $limit
      nextToken: $nextToken
    ) {
      items {
        id
        ownerSub
        sessionId
        batchId
        adId
        businessAccount
        goal
        recommendationType
        currentPrice
        recommendedPrice
        applyAt
        expiresAt
        expectedUnitsSold
        expectedUnitsRemaining
        expectedRevenue
        expectedProfit
        worstCaseProfit
        expectedWaste
        sellThroughProbability
        confidenceScore
        reasonCodes
        explanation
        assumptions
        modelVersion
        decision
        approvedPrice
        approvedAt
        appliedAt
        previousPrice
        createdAt
        updatedAt
        __typename
      }
      nextToken
      __typename
    }
  }
`;

export const listIntelliSokoOfflineQueues = /* GraphQL */ `
  query ListIntelliSokoOfflineQueues(
    $filter: ModelIntelliSokoOfflineQueueFilterInput
    $limit: Int
    $nextToken: String
  ) {
    listIntelliSokoOfflineQueues(
      filter: $filter
      limit: $limit
      nextToken: $nextToken
    ) {
      items {
        id
        ownerSub
        businessAccount
        action
        payload
        idempotencyKey
        status
        attempts
        lastError
        createdAt
        updatedAt
        __typename
      }
      nextToken
      __typename
    }
  }
`;
