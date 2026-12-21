export const updateSokoAd = /* GraphQL */ `
  mutation UpdateSokoAd(
    $input: UpdateSokoAdInput!
    $condition: ModelSokoAdConditionInput
  ) {
    updateSokoAd(input: $input, condition: $condition) {
      id
      sokokntct
      sokotown
      sokolnprcntg
      sokolpymntperiod
      sokodesc
      itemCodeBar
      itemPhoto
      itemSpecifications
      owner
      createdAt
      latitude
      longitude
      sokoname
      businessType
      itemUnit
      unitQuantity
      sokoprice
      itemBrand
      bizName
      bizContact
      Nationality
      purchaseType
      updatedAt
      __typename
    }
  }
`;

export const createIntelliSokoSession = /* GraphQL */ `
  mutation CreateIntelliSokoSession(
    $input: CreateIntelliSokoSessionInput!
    $condition: ModelIntelliSokoSessionConditionInput
  ) {
    createIntelliSokoSession(input: $input, condition: $condition) {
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
  }
`;

export const updateIntelliSokoSession = /* GraphQL */ `
  mutation UpdateIntelliSokoSession(
    $input: UpdateIntelliSokoSessionInput!
    $condition: ModelIntelliSokoSessionConditionInput
  ) {
    updateIntelliSokoSession(input: $input, condition: $condition) {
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
  }
`;

export const deleteIntelliSokoSession = /* GraphQL */ `
  mutation DeleteIntelliSokoSession(
    $input: DeleteIntelliSokoSessionInput!
    $condition: ModelIntelliSokoSessionConditionInput
  ) {
    deleteIntelliSokoSession(input: $input, condition: $condition) {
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
  }
`;

export const createIntelliSokoBatch = /* GraphQL */ `
  mutation CreateIntelliSokoBatch(
    $input: CreateIntelliSokoBatchInput!
    $condition: ModelIntelliSokoBatchConditionInput
  ) {
    createIntelliSokoBatch(input: $input, condition: $condition) {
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
  }
`;

export const updateIntelliSokoBatch = /* GraphQL */ `
  mutation UpdateIntelliSokoBatch(
    $input: UpdateIntelliSokoBatchInput!
    $condition: ModelIntelliSokoBatchConditionInput
  ) {
    updateIntelliSokoBatch(input: $input, condition: $condition) {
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
  }
`;

export const createIntelliSokoSaleEvent = /* GraphQL */ `
  mutation CreateIntelliSokoSaleEvent(
    $input: CreateIntelliSokoSaleEventInput!
    $condition: ModelIntelliSokoSaleEventConditionInput
  ) {
    createIntelliSokoSaleEvent(input: $input, condition: $condition) {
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
  }
`;

export const createIntelliSokoRecommendation = /* GraphQL */ `
  mutation CreateIntelliSokoRecommendation(
    $input: CreateIntelliSokoRecommendationInput!
    $condition: ModelIntelliSokoRecommendationConditionInput
  ) {
    createIntelliSokoRecommendation(input: $input, condition: $condition) {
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
  }
`;

export const updateIntelliSokoRecommendation = /* GraphQL */ `
  mutation UpdateIntelliSokoRecommendation(
    $input: UpdateIntelliSokoRecommendationInput!
    $condition: ModelIntelliSokoRecommendationConditionInput
  ) {
    updateIntelliSokoRecommendation(input: $input, condition: $condition) {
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
  }
`;

export const deleteIntelliSokoRecommendation = /* GraphQL */ `
  mutation DeleteIntelliSokoRecommendation(
    $input: DeleteIntelliSokoRecommendationInput!
    $condition: ModelIntelliSokoRecommendationConditionInput
  ) {
    deleteIntelliSokoRecommendation(input: $input, condition: $condition) {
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
  }
`;

export const createIntelliSokoBatchOutcome = /* GraphQL */ `
  mutation CreateIntelliSokoBatchOutcome(
    $input: CreateIntelliSokoBatchOutcomeInput!
    $condition: ModelIntelliSokoBatchOutcomeConditionInput
  ) {
    createIntelliSokoBatchOutcome(input: $input, condition: $condition) {
      id
      ownerSub
      sessionId
      batchId
      actualQuantitySold
      actualQuantityRemaining
      actualQuantityWasted
      actualRevenue
      actualCost
      actualProfitOrLoss
      selectedRecommendationId
      forecastVariance
      sellerFeedback
      closedAt
      createdAt
      updatedAt
      __typename
    }
  }
`;

export const createIntelliSokoSellerMemory = /* GraphQL */ `
  mutation CreateIntelliSokoSellerMemory(
    $input: CreateIntelliSokoSellerMemoryInput!
    $condition: ModelIntelliSokoSellerMemoryConditionInput
  ) {
    createIntelliSokoSellerMemory(input: $input, condition: $condition) {
      id
      ownerSub
      businessId
      memoryType
      subjectType
      subjectId
      key
      value
      confidenceScore
      sourceType
      sourceId
      effectiveFrom
      effectiveUntil
      confirmedBySeller
      createdAt
      updatedAt
      __typename
    }
  }
`;

export const createIntelliSokoOfflineQueue = /* GraphQL */ `
  mutation CreateIntelliSokoOfflineQueue(
    $input: CreateIntelliSokoOfflineQueueInput!
    $condition: ModelIntelliSokoOfflineQueueConditionInput
  ) {
    createIntelliSokoOfflineQueue(input: $input, condition: $condition) {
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
  }
`;

export const updateIntelliSokoOfflineQueue = /* GraphQL */ `
  mutation UpdateIntelliSokoOfflineQueue(
    $input: UpdateIntelliSokoOfflineQueueInput!
    $condition: ModelIntelliSokoOfflineQueueConditionInput
  ) {
    updateIntelliSokoOfflineQueue(input: $input, condition: $condition) {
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
  }
`;

export const deleteIntelliSokoOfflineQueue = /* GraphQL */ `
  mutation DeleteIntelliSokoOfflineQueue(
    $input: DeleteIntelliSokoOfflineQueueInput!
    $condition: ModelIntelliSokoOfflineQueueConditionInput
  ) {
    deleteIntelliSokoOfflineQueue(input: $input, condition: $condition) {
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
  }
`;
