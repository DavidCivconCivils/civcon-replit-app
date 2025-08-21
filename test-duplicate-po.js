// Test script to verify duplicate PO number validation
// This tests that requisitions are not deleted when a duplicate PO is attempted

const API_BASE = 'http://localhost:5000';

async function testDuplicatePO() {
  console.log('Testing duplicate PO number validation...\n');
  
  // Test data
  const testPONumber = 'CCE9279'; // This PO already exists for requisition 170
  const requisitionId = 171; // REQ-2025-0163 - doesn't have a PO yet
  
  console.log(`Testing with existing PO number: ${testPONumber}`);
  console.log(`Attempting to create PO for requisition: ${requisitionId}\n`);
  
  try {
    // Attempt to create a duplicate PO
    const response = await fetch(`${API_BASE}/api/purchase-orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requisitionId: requisitionId,
        poNumber: testPONumber,
        status: 'issued',
        issueDate: new Date().toISOString(),
        totalAmount: '1000.00'
      }),
      credentials: 'include'
    });
    
    const result = await response.json();
    
    if (!response.ok) {
      console.log('✅ Test PASSED: Server correctly rejected duplicate PO');
      console.log(`   Status: ${response.status}`);
      console.log(`   Message: ${result.message}`);
      console.log(`   Error Type: ${result.error || 'N/A'}`);
      
      // Verify the requisition still exists
      const checkReq = await fetch(`${API_BASE}/api/requisitions/${requisitionId}`, {
        credentials: 'include'
      });
      
      if (checkReq.ok) {
        console.log('\n✅ Requisition verification PASSED: Requisition was NOT deleted');
      } else {
        console.log('\n❌ Requisition verification FAILED: Requisition may have been deleted!');
      }
    } else {
      console.log('❌ Test FAILED: Server should have rejected duplicate PO');
      console.log('   Unexpected success response:', result);
    }
    
  } catch (error) {
    console.error('Test error:', error);
  }
  
  console.log('\n--- Test Complete ---');
}

// Run the test
testDuplicatePO();