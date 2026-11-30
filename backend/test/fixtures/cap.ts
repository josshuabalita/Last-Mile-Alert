/** A small CAP file in the shape the Canadian feeds publish. */
export function capXml(change: Record<string, string> = {}): string {
  const v = {
    identifier: 'urn:oid:1',
    status: 'Actual',
    msgType: 'Alert',
    scope: 'Public',
    references: '',
    responseType: 'Monitor',
    severity: 'Severe',
    expires: '2999-01-01T00:00:00-00:00',
    area: '<polygon>52.8,-118.2 52.8,-118.0 53.0,-118.0 52.8,-118.2</polygon>',
    ...change,
  };
  const french = `<info><language>fr-CA</language><event>feu</event></info>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>${v.identifier}</identifier>
  <sender>test@example.com</sender>
  <sent>2026-11-30T12:00:00-00:00</sent>
  <status>${v.status}</status>
  <msgType>${v.msgType}</msgType>
  <scope>${v.scope}</scope>
  <references>${v.references}</references>
  ${french}
  <info>
    <language>en-CA</language>
    <event>wild fire</event>
    <responseType>${v.responseType}</responseType>
    <severity>${v.severity}</severity>
    <eventCode>
      <valueName>profile:CAP-CP:Event:0.4</valueName>
      <value>wildFire</value>
    </eventCode>
    <expires>${v.expires}</expires>
    <senderName>Test Agency</senderName>
    <headline>Wildfire near town</headline>
    <description>Smoke &amp; flames west of town.</description>
    <instruction>Leave now.</instruction>
    <area><areaDesc>Town</areaDesc>${v.area}</area>
  </info>
</alert>`;
}
