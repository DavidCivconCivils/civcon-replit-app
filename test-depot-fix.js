// Direct test of depot fetching
fetch('http://localhost:5000/api/debug/requisition-depot/79')
  .then(res => res.json())
  .then(data => {
    console.log('DEPOT TEST RESULT:', data);
    if (data.depot) {
      console.log('✅ Depot fetching works:', data.depot.name);
      console.log('✅ Depot email:', data.depot.email);
    } else {
      console.log('❌ No depot found');
    }
  })
  .catch(err => console.error('❌ Test failed:', err));