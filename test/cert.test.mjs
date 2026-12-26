import test, { before, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import tls from 'node:tls'
import { X509Certificate, randomBytes, sign } from 'node:crypto'
import { cert, direct, fields, hostOf, io, isPublic, ocspSays, crlSays } from '../src/cert.mjs'

// A made-up certificate authority. The key belongs to these test certificates only. All are issued for good.example.com and *.wild.example.com.
const wrapped = (kind, b) => `-----BEGIN ${kind}-----\n${b.match(/.{1,64}/g).join('\n')}\n-----END ${kind}-----\n`
const C = Object.fromEntries(Object.entries({
  root: 'MIIBhTCCASygAwIBAgICEAAwCgYIKoZIzj0EAwIwKTESMBAGA1UEAwwJVGVzdCBSb290MRMwEQYDVQQKDApUZXN0IFRydXN0MCAXDTI1MDEwMTAwMDAwMFoYDzIxMjUwMTAxMDAwMDAwWjApMRIwEAYDVQQDDAlUZXN0IFJvb3QxEzARBgNVBAoMClRlc3QgVHJ1c3QwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAATt/RTQWo0PM45e59K/wEDPxBjzJRhxfzcwQV9F/WTQahXvMT3c+apnEJSzk+dDNUwgm5qGteTKkIWIGeE7DF1vo0IwQDAPBgNVHRMBAf8EBTADAQH/MB0GA1UdDgQWBBR/jykDcAp9e1JuKSAFJfnOrIhG/zAOBgNVHQ8BAf8EBAMCAQYwCgYIKoZIzj0EAwIDRwAwRAIgSDPyo2tDHapBmkXld0ZRMmprv50cj/4tBlrtHLDMGfkCICe4mwhWRtfIutR9RCAV3DqpjhIsIPHT9nCAAzzJRUJZ',
  inter: 'MIIBrjCCAVWgAwIBAgICEAIwCgYIKoZIzj0EAwIwKTESMBAGA1UEAwwJVGVzdCBSb290MRMwEQYDVQQKDApUZXN0IFRydXN0MCAXDTI1MDEwMTAwMDAwMFoYDzIxMjUwMTAxMDAwMDAwWjAxMRQwEgYDVQQDDAtUZXN0IElzc3VlcjEZMBcGA1UECgwQVGVzdCBUcnVzdCwgSW5jLjBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABE9AqadGb3DbDRjeN8ydwm7BQbS3QFHjmk9ZZL2u//NBnMVs3RyO7sQVEEbodOx4fXugUPRAfOeQvFlzLt/JLJ2jYzBhMA8GA1UdEwEB/wQFMAMBAf8wHQYDVR0OBBYEFIfzQJ2WNwUuQ8J8j988lOxAXq92MB8GA1UdIwQYMBaAFH+PKQNwCn17Um4pIAUl+c6siEb/MA4GA1UdDwEB/wQEAwIBBjAKBggqhkjOPQQDAgNHADBEAiBQLz8uNpkjHd2Y4A/eaRTj4b2U/g4lR5W0YU2qHvNYJAIgD3BCfubUqEGgDuMV07lgfT53cfOOJ8lWQgs6XoBQgpY=',
  rogue: 'MIIBYjCCAQigAwIBAgICEAEwCgYIKoZIzj0EAwIwFzEVMBMGA1UEAwwMVW5rbm93biBSb290MCAXDTI1MDEwMTAwMDAwMFoYDzIxMjUwMTAxMDAwMDAwWjAXMRUwEwYDVQQDDAxVbmtub3duIFJvb3QwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAATYl1Y6icN14FYzMchulHTuqnmQr/xFmUJvWkgoXePTMz4rkxdNJrc6kDu41j8dtptJYxR66EHRaUmeCtC/5AcKo0IwQDAPBgNVHRMBAf8EBTADAQH/MB0GA1UdDgQWBBSwJSGV1RRY983AvlnHNfI9DF1+NzAOBgNVHQ8BAf8EBAMCAQYwCgYIKoZIzj0EAwIDSAAwRQIhALLT/KoEbzlQtx68FJxGXzKxhZq4CI0T+c6U3YjvUJAOAiBTMZJhyU1stvUTHov8n1fU0rV51/tNj2gR7senje3IyQ==',
  good: 'MIICejCCAiCgAwIBAgICEAMwCgYIKoZIzj0EAwIwMTEUMBIGA1UEAwwLVGVzdCBJc3N1ZXIxGTAXBgNVBAoMEFRlc3QgVHJ1c3QsIEluYy4wIBcNMjUwMTAxMDAwMDAwWhgPMjEyNTAxMDEwMDAwMDBaMBsxGTAXBgNVBAMMEGdvb2QuZXhhbXBsZS5jb20wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAASM1UoWxgWL68poRHmzgcGJdYGfHNK00bD2Xk20wLhGxEDyM24QU7qCbwcKvbqNHDQ82h9jVmrXPrb+Tx/YsdZbo4IBOjCCATYwCQYDVR0TBAIwADAOBgNVHQ8BAf8EBAMCB4AwEwYDVR0lBAwwCgYIKwYBBQUHAwEwHwYDVR0jBBgwFoAUh/NAnZY3BS5DwnyP3zyU7EBer3YwLwYDVR0RBCgwJoIQZ29vZC5leGFtcGxlLmNvbYISKi53aWxkLmV4YW1wbGUuY29tMGEGCCsGAQUFBwEBBFUwUzAkBggrBgEFBQcwAYYYaHR0cDovL29jc3AuZXhhbXBsZS5jb20vMCsGCCsGAQUFBzAChh9odHRwOi8vY2EuZXhhbXBsZS5jb20vaW50ZXIuZGVyMDAGA1UdHwQpMCcwJaAjoCGGH2h0dHA6Ly9jcmwuZXhhbXBsZS5jb20vbGlzdC5jcmwwHQYDVR0OBBYEFJv0GE5zu/GLjBqKd6bLrXYC+shuMAoGCCqGSM49BAMCA0gAMEUCIGD5sozHzfk8Qxx44V+SDneM4m29UTctyU6Cgm9AjEarAiEAxQY59PqOq8scYbBkwRVVW/nIDAJU/eNwoh99ylMfy/s=',
  revoked: 'MIICeTCCAiCgAwIBAgICEAQwCgYIKoZIzj0EAwIwMTEUMBIGA1UEAwwLVGVzdCBJc3N1ZXIxGTAXBgNVBAoMEFRlc3QgVHJ1c3QsIEluYy4wIBcNMjUwMTAxMDAwMDAwWhgPMjEyNTAxMDEwMDAwMDBaMBsxGTAXBgNVBAMMEGdvb2QuZXhhbXBsZS5jb20wWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAASM1UoWxgWL68poRHmzgcGJdYGfHNK00bD2Xk20wLhGxEDyM24QU7qCbwcKvbqNHDQ82h9jVmrXPrb+Tx/YsdZbo4IBOjCCATYwCQYDVR0TBAIwADAOBgNVHQ8BAf8EBAMCB4AwEwYDVR0lBAwwCgYIKwYBBQUHAwEwHwYDVR0jBBgwFoAUh/NAnZY3BS5DwnyP3zyU7EBer3YwLwYDVR0RBCgwJoIQZ29vZC5leGFtcGxlLmNvbYISKi53aWxkLmV4YW1wbGUuY29tMGEGCCsGAQUFBwEBBFUwUzAkBggrBgEFBQcwAYYYaHR0cDovL29jc3AuZXhhbXBsZS5jb20vMCsGCCsGAQUFBzAChh9odHRwOi8vY2EuZXhhbXBsZS5jb20vaW50ZXIuZGVyMDAGA1UdHwQpMCcwJaAjoCGGH2h0dHA6Ly9jcmwuZXhhbXBsZS5jb20vbGlzdC5jcmwwHQYDVR0OBBYEFJv0GE5zu/GLjBqKd6bLrXYC+shuMAoGCCqGSM49BAMCA0cAMEQCIBeBtOFs9bx/Zz/1eJRyWlXDEMVlCBZhjze1Xr3TXwqnAiB2zZPMypVjV6f02ft7Imwp5Pp88tzJbVyQHWLD3khFPw==',
  expired: 'MIICeDCCAh6gAwIBAgICEAUwCgYIKoZIzj0EAwIwMTEUMBIGA1UEAwwLVGVzdCBJc3N1ZXIxGTAXBgNVBAoMEFRlc3QgVHJ1c3QsIEluYy4wHhcNMjUwMTAxMDAwMDAwWhcNMjYwMTAxMDAwMDAwWjAbMRkwFwYDVQQDDBBnb29kLmV4YW1wbGUuY29tMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEjNVKFsYFi+vKaER5s4HBiXWBnxzStNGw9l5NtMC4RsRA8jNuEFO6gm8HCr26jRw0PNofY1Zq1z62/k8f2LHWW6OCATowggE2MAkGA1UdEwQCMAAwDgYDVR0PAQH/BAQDAgeAMBMGA1UdJQQMMAoGCCsGAQUFBwMBMB8GA1UdIwQYMBaAFIfzQJ2WNwUuQ8J8j988lOxAXq92MC8GA1UdEQQoMCaCEGdvb2QuZXhhbXBsZS5jb22CEioud2lsZC5leGFtcGxlLmNvbTBhBggrBgEFBQcBAQRVMFMwJAYIKwYBBQUHMAGGGGh0dHA6Ly9vY3NwLmV4YW1wbGUuY29tLzArBggrBgEFBQcwAoYfaHR0cDovL2NhLmV4YW1wbGUuY29tL2ludGVyLmRlcjAwBgNVHR8EKTAnMCWgI6Ahhh9odHRwOi8vY3JsLmV4YW1wbGUuY29tL2xpc3QuY3JsMB0GA1UdDgQWBBSb9BhOc7vxi4wainemy612AvrIbjAKBggqhkjOPQQDAgNIADBFAiEAkT++xGS7tTJNlvbMt+DuRXmusrRUElZq20MEeSjpLzsCIGvEwvcNHWJ8UnDrm3G3cfHLB6F24jSML2oia69BUr4+',
  future: 'MIICezCCAiKgAwIBAgICEAYwCgYIKoZIzj0EAwIwMTEUMBIGA1UEAwwLVGVzdCBJc3N1ZXIxGTAXBgNVBAoMEFRlc3QgVHJ1c3QsIEluYy4wIhgPMjEwMDAxMDEwMDAwMDBaGA8yMTI1MDEwMTAwMDAwMFowGzEZMBcGA1UEAwwQZ29vZC5leGFtcGxlLmNvbTBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABIzVShbGBYvrymhEebOBwYl1gZ8c0rTRsPZeTbTAuEbEQPIzbhBTuoJvBwq9uo0cNDzaH2NWatc+tv5PH9ix1lujggE6MIIBNjAJBgNVHRMEAjAAMA4GA1UdDwEB/wQEAwIHgDATBgNVHSUEDDAKBggrBgEFBQcDATAfBgNVHSMEGDAWgBSH80CdljcFLkPCfI/fPJTsQF6vdjAvBgNVHREEKDAmghBnb29kLmV4YW1wbGUuY29tghIqLndpbGQuZXhhbXBsZS5jb20wYQYIKwYBBQUHAQEEVTBTMCQGCCsGAQUFBzABhhhodHRwOi8vb2NzcC5leGFtcGxlLmNvbS8wKwYIKwYBBQUHMAKGH2h0dHA6Ly9jYS5leGFtcGxlLmNvbS9pbnRlci5kZXIwMAYDVR0fBCkwJzAloCOgIYYfaHR0cDovL2NybC5leGFtcGxlLmNvbS9saXN0LmNybDAdBgNVHQ4EFgQUm/QYTnO78YuMGop3psutdgL6yG4wCgYIKoZIzj0EAwIDRwAwRAIgU+MCZXZpff2/R3eV/VUWhYu0ldGP9J44AmqaOLD/2WMCIFzSXP1U33D37w7qx/b2eMuB0Fdavj0nV/vNLI5p+YnO',
  self: 'MIICQzCCAemgAwIBAgICEAcwCgYIKoZIzj0EAwIwGzEZMBcGA1UEAwwQZ29vZC5leGFtcGxlLmNvbTAgFw0yNTAxMDEwMDAwMDBaGA8yMTI1MDEwMTAwMDAwMFowGzEZMBcGA1UEAwwQZ29vZC5leGFtcGxlLmNvbTBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABIzVShbGBYvrymhEebOBwYl1gZ8c0rTRsPZeTbTAuEbEQPIzbhBTuoJvBwq9uo0cNDzaH2NWatc+tv5PH9ix1lujggEZMIIBFTAJBgNVHRMEAjAAMA4GA1UdDwEB/wQEAwIHgDATBgNVHSUEDDAKBggrBgEFBQcDATAvBgNVHREEKDAmghBnb29kLmV4YW1wbGUuY29tghIqLndpbGQuZXhhbXBsZS5jb20wYQYIKwYBBQUHAQEEVTBTMCQGCCsGAQUFBzABhhhodHRwOi8vb2NzcC5leGFtcGxlLmNvbS8wKwYIKwYBBQUHMAKGH2h0dHA6Ly9jYS5leGFtcGxlLmNvbS9pbnRlci5kZXIwMAYDVR0fBCkwJzAloCOgIYYfaHR0cDovL2NybC5leGFtcGxlLmNvbS9saXN0LmNybDAdBgNVHQ4EFgQUm/QYTnO78YuMGop3psutdgL6yG4wCgYIKoZIzj0EAwIDSAAwRQIgBRH2WIounbcZNwuScCdmVFGHDkZLJa1RVImfYS6Wz/MCIQCfht0KCKyFB3XRfDhamXhfj3HEyvuO2vDjHJ+3rd3fmQ==',
  unknown: 'MIICYTCCAgagAwIBAgICEAgwCgYIKoZIzj0EAwIwFzEVMBMGA1UEAwwMVW5rbm93biBSb290MCAXDTI1MDEwMTAwMDAwMFoYDzIxMjUwMTAxMDAwMDAwWjAbMRkwFwYDVQQDDBBnb29kLmV4YW1wbGUuY29tMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEjNVKFsYFi+vKaER5s4HBiXWBnxzStNGw9l5NtMC4RsRA8jNuEFO6gm8HCr26jRw0PNofY1Zq1z62/k8f2LHWW6OCATowggE2MAkGA1UdEwQCMAAwDgYDVR0PAQH/BAQDAgeAMBMGA1UdJQQMMAoGCCsGAQUFBwMBMB8GA1UdIwQYMBaAFLAlIZXVFFj3zcC+Wcc18j0MXX43MC8GA1UdEQQoMCaCEGdvb2QuZXhhbXBsZS5jb22CEioud2lsZC5leGFtcGxlLmNvbTBhBggrBgEFBQcBAQRVMFMwJAYIKwYBBQUHMAGGGGh0dHA6Ly9vY3NwLmV4YW1wbGUuY29tLzArBggrBgEFBQcwAoYfaHR0cDovL2NhLmV4YW1wbGUuY29tL2ludGVyLmRlcjAwBgNVHR8EKTAnMCWgI6Ahhh9odHRwOi8vY3JsLmV4YW1wbGUuY29tL2xpc3QuY3JsMB0GA1UdDgQWBBSb9BhOc7vxi4wainemy612AvrIbjAKBggqhkjOPQQDAgNJADBGAiEA3CxnI7TtZpGs4sx1NoXWd1eebW4PGg9k1Zp8RsEDdScCIQC8u+5pXXBtwibBBho+T+KhudgoaVW+2HqWHdxOSZ6Ijw=='
}).map(([name, b]) => [name, wrapped('CERTIFICATE', b)]))
const KEY = wrapped('EC PRIVATE KEY', 'MHcCAQEEIKKCmQKwwDHMlCsDYIF5wkLM1ggqOl8BHcDzwIWrGWMAoAoGCCqGSM49AwEHoUQDQgAEjNVKFsYFi+vKaER5s4HBiXWBnxzStNGw9l5NtMC4RsRA8jNuEFO6gm8HCr26jRw0PNofY1Zq1z62/k8f2LHWWw==')
const ROGUE_KEY = wrapped('EC PRIVATE KEY', 'MHcCAQEEILklOHvfhg1XEegYiVBdDZNfBRIbQESIWbh7182eN+BNoAoGCCqGSM49AwEHoUQDQgAE2JdWOonDdeBWMzHIbpR07qp5kK/8RZlCb1pIKF3j0zM+K5MXTSa3OpA7uNY/HbabSWMUeuhB0WlJngrQv+QHCg==')
const OCSP = {
  good: Buffer.from('MIICtwoBAKCCArAwggKsBgkrBgEFBQcwAQEEggKdMIICmTCBlaEbMBkxFzAVBgNVBAMMDlRlc3QgUmVzcG9uZGVyGA8yMDI2MTIyNjEzMjgwNlowZTBjMDswCQYFKw4DAhoFAAQUGAih4aJaQjpgnH6FpXdp0HRomt8EFIfzQJ2WNwUuQ8J8j988lOxAXq92AgIQA4AAGA8yMDI2MTIyNjEzMjgwNlqgERgPMjEyNjEyMDIxMzI4MDZaMAoGCCqGSM49BAMCA0gAMEUCIQC5vZkq9IvpBm65ZhiLYn0eLUw6NiS4O4TLcOKXJY5LngIgDIOyL3NsTgwqmGMaMFrZz7cXsMs60FGfOBx+yKqoDd6gggGnMIIBozCCAZ8wggFEoAMCAQICAhAJMAoGCCqGSM49BAMCMDExFDASBgNVBAMMC1Rlc3QgSXNzdWVyMRkwFwYDVQQKDBBUZXN0IFRydXN0LCBJbmMuMCAXDTI1MDEwMTAwMDAwMFoYDzIxMjUwMTAxMDAwMDAwWjAZMRcwFQYDVQQDDA5UZXN0IFJlc3BvbmRlcjBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABCEGthu4KbjfL0H98HiWr9ehzdhykwWiUM+qi8xnVLP2IUqLfaIa6pqgIycEBdv8xWb98tClk4YMmC2/YHy5y7ajYjBgMAkGA1UdEwQCMAAwEwYDVR0lBAwwCgYIKwYBBQUHAwkwHQYDVR0OBBYEFKtgs3ST6jd411ztSMwDfyIy4yvPMB8GA1UdIwQYMBaAFIfzQJ2WNwUuQ8J8j988lOxAXq92MAoGCCqGSM49BAMCA0kAMEYCIQCVlKA6LEW6fSwgmXyhJWSnElOgeGhYxbws8RQNTIJhygIhAKwTIDWZwBSSdzt0yB0dvobUOIAzyl0Ya8jR4UnwL741', 'base64'),
  revoked: Buffer.from('MIICyQoBAKCCAsIwggK+BgkrBgEFBQcwAQEEggKvMIICqzCBpqEbMBkxFzAVBgNVBAMMDlRlc3QgUmVzcG9uZGVyGA8yMDI2MTIyNjEzMjgwNlowdjB0MDswCQYFKw4DAhoFAAQUGAih4aJaQjpgnH6FpXdp0HRomt8EFIfzQJ2WNwUuQ8J8j988lOxAXq92AgIQBKERGA8yMDI2MTIyNjEzMjgwNVoYDzIwMjYxMjI2MTMyODA2WqARGA8yMTI2MTIwMjEzMjgwNlowCgYIKoZIzj0EAwIDSQAwRgIhALN+m/v+hDhikXqajDjrmB5CaYHdDSAeoXyNA94qL2MBAiEArQ3Y0lPjrEQdnJQ/SVCXfckPFwJa+lfk+lDsXXhKjDygggGnMIIBozCCAZ8wggFEoAMCAQICAhAJMAoGCCqGSM49BAMCMDExFDASBgNVBAMMC1Rlc3QgSXNzdWVyMRkwFwYDVQQKDBBUZXN0IFRydXN0LCBJbmMuMCAXDTI1MDEwMTAwMDAwMFoYDzIxMjUwMTAxMDAwMDAwWjAZMRcwFQYDVQQDDA5UZXN0IFJlc3BvbmRlcjBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABCEGthu4KbjfL0H98HiWr9ehzdhykwWiUM+qi8xnVLP2IUqLfaIa6pqgIycEBdv8xWb98tClk4YMmC2/YHy5y7ajYjBgMAkGA1UdEwQCMAAwEwYDVR0lBAwwCgYIKwYBBQUHAwkwHQYDVR0OBBYEFKtgs3ST6jd411ztSMwDfyIy4yvPMB8GA1UdIwQYMBaAFIfzQJ2WNwUuQ8J8j988lOxAXq92MAoGCCqGSM49BAMCA0kAMEYCIQCVlKA6LEW6fSwgmXyhJWSnElOgeGhYxbws8RQNTIJhygIhAKwTIDWZwBSSdzt0yB0dvobUOIAzyl0Ya8jR4UnwL741', 'base64')
}
// Lists the certificate "revoked".
const LIST = Buffer.from('MIHjMIGJAgEBMAoGCCqGSM49BAMCMDExFDASBgNVBAMMC1Rlc3QgSXNzdWVyMRkwFwYDVQQKDBBUZXN0IFRydXN0LCBJbmMuFw0yNjEyMjYxMzI4MDZaGA8yMTI2MTIwMjEzMjgwNlowFTATAgIQBBcNMjYxMjI2MTMyODA1WqAOMAwwCgYDVR0UBAMCAQEwCgYIKoZIzj0EAwIDSQAwRgIhANw14k4vDdMtpy+DFgACe5nHRcTxa1F5WSZQ+r2YDwqWAiEAlWJKCYHHMVk/GCGR6vdA9OnALNovqz12lnUsN05TH88=', 'base64')
const realNow = Date.now, x = name => new X509Certificate(C[name]), DAY = 86400000

const open = [], real = { ...io }, files = new Map(), asked = []
let dns
const listen = server => new Promise(r => { open.push(server); server.listen(0, '127.0.0.1', () => r(server.address().port)) })
const serve = async (chain, { staple = null, ...options } = {}) => {
  const server = tls.createServer({ key: KEY, cert: chain.map(n => C[n]).join(''), ...options })
  if (staple) server.on('OCSPRequest', (_, __, done) => done(null, staple))
  server.on('tlsClientError', () => {})
  return listen(server)
}
const realRequest = http.request
before(async () => {
  Object.assign(io, { roots: [C.root], lookup: async (host, family) => { const r = dns[host]?.[family]; if (!r) throw Object.assign(new Error('no'), { code: dns[host] ? 'ENODATA' : 'ENOTFOUND' }); return r }, isPublic: ip => ip === '127.0.0.1' || real.isPublic(ip) })
  // Stands in for the issuer's web servers, which are asked on port 80.
  const port = await listen(http.createServer((req, res) => { const b = files.get(`${req.headers.host}${req.url}`); res.writeHead(b ? 200 : 404); res.end(b) }))
  http.request = (o, done) => { asked.push(`${o.headers.host}${o.path}`); assert.deepEqual([o.host, o.port], ['127.0.0.1', 80]); return realRequest({ ...o, port }, done) }
})
beforeEach(() => { files.clear(); asked.length = 0; io.now = real.now; dns = Object.fromEntries(['good.example.com', 'other.example.com', 'a.wild.example.com', 'ocsp.example.com', 'ca.example.com', 'crl.example.com'].map(h => [h, { 4: ['127.0.0.1'] }])) })
after(() => { Object.assign(io, real); http.request = realRequest; for (const s of open) { s.closeAllConnections?.(); s.close() } })
const at = (port, host = 'good.example.com', claims = []) => cert.run({ ...direct({ host, port }), claims })

test('a good certificate', async () => {
  const r = await at(await serve(['good', 'inter'], { staple: OCSP.good }))
  assert.equal(r.status, 'answered')
  assert.deepEqual([r.certificate_valid, r.reason, r.hostname_matches, r.chain_trusted, r.revocation, r.valid_from, r.valid_to, r.subject, r.issuer], [true, 'ok', true, true, 'good', '2025-01-01T00:00:00.000Z', '2125-01-01T00:00:00.000Z', 'CN=good.example.com', 'CN=Test Issuer, O=Test Trust, Inc.'])
  assert.match(r.answer, /^Yes, the certificate of good\.example\.com:\d+ is valid: Test Trust, Inc\. \(Test Issuer\) issued it/)
  assert.equal(Object.keys(r).find(k => fields.includes(k)), 'certificate_valid')
  assert.ok(fields.every(f => f in r))
})

test('each fault is told apart', async () => {
  for (const [chain, reason, trusted, words] of [
    [['expired', 'inter'], 'expired', true, /^No, .*it expired on 2026-01-01/], [['future', 'inter'], 'not_yet_valid', true, /not valid before 2100-01-01/],
    [['self'], 'self_signed', false, /self-signed/], [['unknown', 'rogue'], 'untrusted_chain', false, /does not lead to a trusted root/]
  ]) {
    const r = await at(await serve(chain))
    assert.deepEqual([r.status, r.certificate_valid, r.reason, r.chain_trusted, r.revocation], ['answered', false, reason, trusted, 'not_checked'], reason); assert.match(r.answer, words)
  }
})

test('the name must match, wildcards for one label only', async () => {
  const port = await serve(['good', 'inter']), r = await at(port, 'other.example.com')
  assert.deepEqual([r.certificate_valid, r.reason, r.hostname_matches, r.chain_trusted], [false, 'name_mismatch', false, true])
  assert.match(r.answer, /not issued for other\.example\.com but for good\.example\.com/)
  assert.equal((await at(port, 'a.wild.example.com')).certificate_valid, true)
  dns['b.a.wild.example.com'] = dns['good.example.com']
  assert.equal((await at(port, 'b.a.wild.example.com')).reason, 'name_mismatch')
})

test('all faults are named, the gravest as the reason', async () => {
  const r = await at(await serve(['expired', 'inter']), 'other.example.com')
  assert.equal(r.reason, 'expired'); assert.match(r.answer, /expired on .*also, it is not issued for other/)
})

test('a missing intermediate is not valid, and is told from an unknown issuer', async () => {
  const port = await serve(['good'])
  assert.equal((await at(port)).reason, 'untrusted_chain')
  files.set('ca.example.com/inter.der', x('inter').raw)
  const r = await at(port)
  assert.deepEqual([r.certificate_valid, r.chain_trusted, r.reason], [false, false, 'incomplete_chain']); assert.match(r.answer, /most browsers fetch it themselves/)
})

test('addresses inside a certificate pass the same rule', async () => {
  for (const h of ['ocsp', 'crl', 'ca']) dns[`${h}.example.com`] = { 4: ['192.168.0.10'] }
  assert.equal((await at(await serve(['good', 'inter']))).revocation, 'not_checked')
  assert.deepEqual(asked, [])
})

test('revocation: stapled, asked for, listed, or said to be unchecked', async () => {
  let r = await at(await serve(['revoked', 'inter'], { staple: OCSP.revoked }))
  assert.deepEqual([r.certificate_valid, r.reason, r.revocation, r.chain_trusted], [false, 'revoked', 'revoked', true]); assert.deepEqual(asked, [])
  const port = await serve(['revoked', 'inter'])
  r = await at(port)
  assert.deepEqual([r.certificate_valid, r.revocation], [true, 'not_checked']); assert.match(r.answer, /Whether it has been revoked could not be checked/)
  files.set('ocsp.example.com/', OCSP.revoked)
  assert.equal((await at(port)).reason, 'revoked')
  files.clear(); files.set('crl.example.com/list.crl', LIST)
  r = await at(port)
  assert.equal(r.reason, 'revoked'); assert.match(r.answer, /revocation list/)
  assert.equal((await at(await serve(['good', 'inter']))).revocation, 'good')
})

test('an OCSP response or a list counts only if signed, current and about this certificate', () => {
  const now = Date.now()
  assert.equal(ocspSays(OCSP.good, x('good'), x('inter'), now), 'good')
  assert.equal(ocspSays(OCSP.revoked, x('revoked'), x('inter'), now), 'revoked')
  assert.equal(ocspSays(OCSP.good, x('revoked'), x('inter'), now), null)
  assert.equal(ocspSays(OCSP.good, x('good'), x('rogue'), now), null)
  assert.equal(ocspSays(OCSP.good, x('good'), x('inter'), Date.UTC(2020, 0)), null)
  const url = 'http://crl.example.com/list.crl'
  assert.equal(crlSays(LIST, url, x('good'), x('inter'), now), 'good')
  assert.equal(crlSays(LIST, url, x('revoked'), x('inter'), now), 'revoked')
  assert.equal(crlSays(LIST, url, x('unknown'), x('rogue'), now), null)
  assert.equal(crlSays(LIST, url, x('good'), x('inter'), Date.UTC(2127, 0)), null)
  const bad = Buffer.from(LIST); bad[bad.length - 3] ^= 1
  assert.notEqual(crlSays(bad, url, x('revoked'), x('inter'), now), 'revoked')
  const forged = Buffer.from(OCSP.revoked), i = forged.indexOf(Buffer.from('Test Responder')); assert.ok(i > 0); forged[OCSP.revoked.indexOf(x('revoked').serialNumber, 0, 'hex')] ^= 1
  assert.equal(ocspSays(forged, x('revoked'), x('inter'), now), null)
})

test('private and reserved addresses are never connected to', async () => {
  for (const ip of ['0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.31.0.1', '192.168.1.1', '198.18.0.1', '224.0.0.1', '255.255.255.255', '::', '::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8', '::ffff:7f00:1', '64:ff9b::7f00:1', 'fc00::1', 'fd12::1', 'fe80::1', 'fec0::1', 'ff02::1', '2001:db8::1', '2002:7f00:1::', '2001::1', 'x', '']) assert.equal(isPublic(ip), false, ip)
  for (const ip of ['1.1.1.1', '100.128.0.1', '172.32.0.1', '192.169.0.1', '2606:4700::1111', '2a00:1450:4001::1']) assert.equal(isPublic(ip), true, ip)
  let hits = 0
  const port = await listen(net.createServer(s => { hits++; s.destroy() }))
  io.isPublic = real.isPublic
  try {
    for (const where of [{ 4: ['127.0.0.1'] }, { 4: ['10.0.0.1'], 6: ['::1'] }, { 6: ['::ffff:127.0.0.1'] }, { 6: ['fe80::1'] }]) {
      dns['trap.example.com'] = where
      const r = await at(port, 'trap.example.com')
      assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /private or reserved address/); assert.equal('certificate_valid' in r, false)
    }
  } finally { io.isPublic = ip => ip === '127.0.0.1' || real.isPublic(ip) }
  assert.equal(hits, 0)
})

test('host names', async () => {
  for (const [written, host, port] of [['Example.COM', 'example.com', 443], ['example.com.', 'example.com', 443], ['https://example.com:8443/a?b=c', 'example.com', 8443], ['http://example.com/x', 'example.com', 443], ['example.com:993', 'example.com', 993], ['münchen.de', 'xn--mnchen-3ya.de', 443], [' example.com ', 'example.com', 443]]) assert.deepEqual(hostOf(written), { host, port }, written)
  assert.deepEqual(hostOf('example.com', 993), { host: 'example.com', port: 993 })
  for (const written of ['127.0.0.1', '1.1.1.1', '2130706433', '0x7f000001', '0177.0.0.1', '[::1]', '[::ffff:7f00:1]', 'https://10.0.0.1/', 'localhost', 'a.localhost', 'printer.local', 'db.internal', 'metadata.google.internal', 'intranet', 'exa mple.com', 'user@example.com', '*.example.com', 'exa_mple..com', '-a.example.com', 'example.com:99999', '']) assert.equal(typeof hostOf(written), 'string', written)
  for (const host of ['127.0.0.1', 'localhost', 'not a host']) assert.equal((await cert.run(direct({ host }))).status, 'invalid_input', host)
  assert.equal((await cert.run(direct({ host: 'good.example.com', port: 0 }))).status, 'invalid_input')
  assert.equal(direct({ port: 443 }), null)
})

test('no server, no name, no TLS: no verdict', async () => {
  const closed = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)) }) })
  const plain = await listen(net.createServer(s => { s.on('error', () => {}); s.end('220 hello\r\n') }))
  for (const [r, words] of [[await at(closed), /refused the connection/], [await at(plain), /No certificate could be read/], [await at(443, 'nope.example.com'), /does not exist in DNS/]]) {
    assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, words); assert.equal('certificate_valid' in r, false)
  }
  dns['empty.example.com'] = {}
  assert.match((await at(443, 'empty.example.com')).answer, /has no address in DNS/)
})

test('a silent server is given up on in time', { timeout: 40000 }, async () => {
  const start = Date.now(), r = await at(await listen(net.createServer(s => s.on('error', () => {}))))
  assert.equal(r.status, 'cannot_determine'); assert.match(r.answer, /in time/); assert.ok(Date.now() - start < 30000)
})

test('old protocols and client certificates do not hide the certificate', async () => {
  let r = await at(await serve(['good', 'inter'], { maxVersion: 'TLSv1.2' }))
  assert.deepEqual([r.certificate_valid, r.protocol], [true, 'TLSv1.2'])
  r = await at(await serve(['good', 'inter'], { minVersion: 'TLSv1', maxVersion: 'TLSv1.1', ciphers: 'DEFAULT@SECLEVEL=0' }))
  assert.deepEqual([r.certificate_valid, r.protocol], [true, 'TLSv1.1']); assert.match(r.answer, /browsers refuse/)
  for (const maxVersion of ['TLSv1.2', 'TLSv1.2', 'TLSv1.2', 'TLSv1.3']) assert.equal((await at(await serve(['good', 'inter'], { requestCert: true, rejectUnauthorized: true, maxVersion, staple: OCSP.good }))).certificate_valid, true, maxVersion)
})

test('the server is asked by name', async () => {
  const port = await serve(['self'], { SNICallback: (name, done) => done(null, tls.createSecureContext({ key: KEY, cert: name === 'good.example.com' ? C.good + C.inter : C.self })) })
  assert.equal((await at(port)).certificate_valid, true)
})

test('statements get a yes or a no, and nothing asked is dropped', async () => {
  const good = await serve(['good', 'inter'], { staple: OCSP.good }), old = await serve(['expired', 'inter'])
  const say = async (port, about, value = null, compare = 'is') => (await at(port, undefined, [{ about, value, compare }])).answer
  for (const [port, about, value, compare, words] of [
    [good, 'expired', null, 'is', /^It has not expired/], [old, 'expired', null, 'is', /^It expired on 2026-01-01/], [good, 'self_signed', null, 'is', /^No, it is not self-signed/],
    [good, 'issuer', 'test trust', 'is', /^Yes, /], [good, 'issuer', 'DigiCert', 'is', /^No, .* not DigiCert/], [good, 'revoked', null, 'is', /^It has not been revoked/], [old, 'revoked', null, 'is', /^Whether it has been revoked could not/],
    [good, 'valid_to', '2125-01-01', 'is', /^Yes, /], [good, 'valid_to', '2125-01-02', 'is', /^No, /], [good, 'valid_to', '2125', 'before', /^No, /], [good, 'valid_to', '01', 'is', /^Yes, /], [good, 'valid_to', '2027-01', 'after', /^Yes, /],
    [good, 'days_left', '30', 'by', /^No, \d+ days are left/], [good, 'days_left', '30', 'from', /^Yes, /], [old, 'days_left', '0', 'after', /^No, it expired \d+ days ago/], [good, 'name_matches', null, 'is', /^Yes, it covers/], [good, 'trusted', null, 'is', /^Yes, /], [old, 'valid', null, 'is', /^No, the certificate of/]
  ]) assert.match(await say(port, about, value, compare), words, `${about} ${value} ${compare}`)
  const r = await cert.run({ topic: 'certificate_check', hosts: ['good.example.com', 'other.example.com', '10.0.0.1'], port: good, claims: [], more: true })
  assert.match(r.answer, /^1 of the 2 certificates read is valid; 1 could not be checked\..*other\.example\.com.*IP address.*outside this service/); assert.equal(r.checked.length, 2)
  assert.equal((await cert.run({ topic: 'other', hosts: [], port: null, claims: [], more: false })).status, 'invalid_input')
  assert.equal((await cert.run({ topic: 'certificate_check', hosts: [], port: null, claims: [], more: false })).status, 'cannot_determine')
})

test('what the readers report must be in the question', () => {
  const f = { topic: 'certificate_check', hosts: ['github.com'], port: null, claims: [], more: false }, q = 'Is the certificate of github.com on port 8443 issued by DigiCert and good until March 2027?'
  assert.equal(cert.check(f, q), null)
  assert.ok(cert.check({ ...f, hosts: ['gitlab.com'] }, q)); assert.ok(cert.check({ ...f, port: 443 }, q)); assert.equal(cert.check({ ...f, port: 8443 }, q), null)
  const claim = (about, value, compare = 'is') => cert.check({ ...f, claims: [{ about, value, compare }] }, q)
  assert.equal(claim('issuer', 'DigiCert'), null); assert.ok(claim('issuer', 'Sectigo')); assert.equal(claim('valid_to', '2027-03'), null); assert.ok(claim('valid_to', '2026-03')); assert.ok(claim('valid_to', 'March'))
  assert.equal(cert.key(f), cert.key({ ...f, hosts: ['https://GitHub.com/'], claims: [{ about: 'valid', value: null, compare: 'is' }] }))
})

const seq = (tag, ...parts) => { const b = Buffer.concat(parts), n = b.length; return Buffer.concat([Buffer.from(n < 128 ? [tag, n] : n < 256 ? [tag, 0x81, n] : [tag, 0x82, n >> 8, n & 255]), b]) }
// The root nobody knows once more under another serial number, so that every copy is an issuer of every other.
function twin(n) {
  const raw = Buffer.from(x('rogue').raw), start = raw.indexOf(Buffer.from([0x30, 0x82]), 4) === 4 ? 4 : 4 - (raw[1] === 0x81 ? 1 : 0), size = raw[start + 1] === 0x82 ? raw.readUInt16BE(start + 2) + 4 : raw[start + 1] === 0x81 ? raw[start + 2] + 3 : raw[start + 1] + 2
  const tbs = Buffer.from(raw.subarray(start, start + size)), at = tbs.indexOf(Buffer.from(x('rogue').serialNumber, 'hex')); tbs[at + 1] = n
  return seq(0x30, tbs, Buffer.from('300a06082a8648ce3d040302', 'hex'), seq(3, Buffer.from([0]), sign('sha256', tbs, ROGUE_KEY)))
}

test('issuers that all issue each other do not send the search in circles', { timeout: 30000 }, async () => {
  const twins = Array.from({ length: 10 }, (_, i) => twin(i + 1)); assert.ok(new X509Certificate(twins[0]).verify(x('rogue').publicKey))
  C.twins = twins.map(b => wrapped('CERTIFICATE', b.toString('base64'))).join('')
  const port = await serve(['unknown', 'twins']), start = Date.now(), r = await at(port)
  assert.deepEqual([r.certificate_valid, r.reason], [false, 'untrusted_chain']); assert.ok(Date.now() - start < 2000, `${Date.now() - start} ms`)
})

test('a very long host is refused before anything is matched', async () => {
  for (const host of ['a'.repeat(59000), `https://${'a.'.repeat(29000)}`, ' \t'.repeat(29000) + 'x', '-'.repeat(59000)]) { const start = Date.now(), r = await cert.run(direct({ host })); assert.equal(r.status, 'invalid_input'); assert.ok(r.answer.length < 200); assert.ok(Date.now() - start < 1000) }
  assert.equal((await cert.run(direct({ host: 'good.example.com', port: 'x'.repeat(50000) }))).status, 'invalid_input')
  assert.ok(cert.check({ topic: 'certificate_check', hosts: ['a'.repeat(500)], port: null, claims: [], more: false }, 'a'.repeat(500)))
})

// Replies no honest issuer sends: cut off, changed, endless, nested or random.
const deep = n => { let b = Buffer.from([5, 0]); for (let i = 0; i < n; i++) b = seq(0x30, b); return b }
const nested = seq(0x30, ...Array.from({ length: 200 }, () => deep(80))), hollow = Buffer.concat([Buffer.from([0x30, 0x84, 0, 0xb7, 0x1a, 0xfa]), Buffer.from('3000'.repeat(6000001), 'hex')])
const spoilt = good => [Buffer.alloc(0), Buffer.from([0x30]), Buffer.from([0x30, 0x80]), Buffer.from([0x30, 0x88, 255, 255, 255, 255, 255, 255, 255, 255]), deep(9000), nested, Buffer.alloc(100000, 0x30), Buffer.alloc(100000), ...Array.from({ length: 200 }, (_, i) => randomBytes(i * 7)), ...Array.from(good, (_, i) => good.subarray(0, i))]

test('hostile OCSP replies and lists prove nothing', { timeout: 60000 }, () => {
  const now = Date.now(), url = 'http://crl.example.com/list.crl', says = f => { try { return f() } catch (e) { assert.ok(e instanceof Error); return null } }
  const start = Date.now()
  for (const b of spoilt(OCSP.good)) assert.equal(says(() => ocspSays(b, x('good'), x('inter'), now)), null)
  for (const b of [...spoilt(LIST), hollow]) assert.equal(says(() => crlSays(b, url, x('good'), x('inter'), now)), null)
  // One changed byte: only the certificate the responder adds beside its signature may differ without harm.
  for (let i = 0; i < OCSP.revoked.length; i++) { const b = Buffer.from(OCSP.revoked); b[i] ^= 1 << i % 8; assert.notEqual(says(() => ocspSays(b, x('revoked'), x('inter'), now)), 'good', String(i)) }
  for (let i = 0; i < LIST.length; i++) { const b = Buffer.from(LIST); b[i] ^= 1 << i % 8; assert.notEqual(says(() => crlSays(b, url, x('revoked'), x('inter'), now)), 'good', String(i)) }
  assert.ok(Date.now() - start < 15000, `${Date.now() - start} ms`)
})

test('a hostile reply over the network leaves revocation unchecked', { timeout: 60000 }, async () => {
  const port = await serve(['good', 'inter'])
  // An hour later, so that no list is remembered; the answer is asked for with nothing else in reach.
  let hour = 1
  for (const b of [OCSP.good.subarray(0, 300), deep(9000), nested, randomBytes(5000), Buffer.alloc(200000, 0x30)]) {
    for (const where of ['ocsp.example.com/', 'crl.example.com/list.crl']) files.set(where, b)
    const now = Date.now; hour++; Date.now = () => now() + hour * 7200000
    try { const r = await at(port); assert.deepEqual([r.status, r.certificate_valid, r.revocation], ['answered', true, 'not_checked']) } finally { Date.now = now }
    const r = await at(await serve(['good', 'inter'], { staple: b.subarray(0, 60000) })); assert.equal(r.status, 'answered'); assert.notEqual(r.revocation, 'revoked')
  }
})

test('a refusal that never ends does not hold up the answer', { timeout: 15000 }, async () => {
  const slow = await listen(http.createServer((req, res) => { res.writeHead(404); res.write('x') })), usual = http.request
  http.request = (o, done) => realRequest({ ...o, port: slow }, done)
  try { const start = Date.now(); const r = await at(await serve(['unknown'])); assert.equal(r.reason, 'untrusted_chain'); assert.ok(Date.now() - start < 3000) } finally { http.request = usual }
})

test('about to expire, without a number of days', async () => {
  const f = { topic: 'certificate_check', hosts: ['github.com'], port: null, claims: [{ about: 'days_left', value: null, compare: 'by' }], more: false }
  assert.equal(cert.check(f, 'Is the certificate of github.com about to expire?'), null)
  const port = await serve(['good', 'inter'], { staple: OCSP.good }), end = Date.UTC(2125, 0, 1)
  assert.match((await at(port, undefined, f.claims)).answer, /^No, \d+ days are left; 30 days or fewer count as soon here\. The certificate of/)
  assert.match((await at(await serve(['expired', 'inter']), undefined, f.claims)).answer, /^It has already expired: /)
  io.now = () => end - 10.5 * DAY
  const old = await serve(['good', 'inter'])
  assert.match((await at(old, undefined, f.claims)).answer, /^Yes, 10 days are left/)
  assert.match((await at(old, undefined, [{ about: 'days_left', value: '10', compare: 'by' }])).answer, /^No, /)
})

test('no verdict goes further than what was read', async () => {
  const trusted = [{ about: 'trusted', value: null, compare: 'is' }], by = value => [{ about: 'issuer', value, compare: 'is' }]
  assert.match((await at(await serve(['expired', 'inter']), undefined, trusted)).answer, /^Its chain leads to a trusted root, but the certificate is not valid\. The certificate of .* is not valid: it expired/)
  const good = await serve(['good', 'inter'], { staple: OCSP.good })
  for (const [name, yes] of [['TTI', true], ['Test Trust Certificate Authority', true], ['Test Issuer', true], ['te', false], ['Other Trust', false]]) assert.match((await at(good, undefined, by(name))).answer, yes ? /^Yes, / : /^No, /, name)
  // Two days later, so that the issuer's certificate is not remembered from another test.
  dns['ca.example.com'] = {}
  const now = Date.now; Date.now = () => now() + 2 * DAY
  let r; try { r = await at(await serve(['good'])) } finally { Date.now = now }
  assert.equal(r.certificate_valid, false); assert.match(r.answer, /its issuer could not be asked for a certificate the server may have left out/)
})

test('readings that name different parts of the general state agree, and then no yes or no rests on them', async () => {
  const good = await serve(['good', 'inter'], { staple: OCSP.good }), old = await serve(['expired', 'inter']), claim = about => ({ about, value: null, compare: 'is' }), whole = ['valid', 'trusted', 'name_matches']
  const issuer = { about: 'issuer', value: 'Test Trust', compare: 'is' }
  let n = 0
  // Two readers read one question; the reading of the first is answered, as in reader.mjs.
  const both = async (port, one, two, extra = []) => {
    const q = `Question ${++n}: is all well with good.example.com on port ${port}, by Test Trust?`, [a, b] = [one, two].map(l => ({ topic: 'certificate_check', hosts: ['good.example.com'], port, claims: [...l.map(claim), ...extra], more: false }))
    assert.equal(cert.check(a, q), null); assert.equal(cert.check(b, q), null); assert.equal(cert.key(a), cert.key(b))
    return (await cert.run(a)).answer
  }
  for (const [one, two] of [[whole, [...whole, 'expired']], [[...whole, 'expired'], whole], [['trusted', 'expired'], ['trusted', 'name_matches']], [['valid', 'revoked'], ['valid']], [['valid'], ['expired']], [['expired'], ['valid']]]) {
    assert.match(await both(good, one, two), /^The certificate of \S+ is valid: /); assert.match(await both(old, one, two), /^The certificate of \S+ is not valid: it expired on 2026-01-01.*In order: the name and its chain\. Whether it has been revoked was not checked/)
  }
  const mixed = await both(good, ['valid'], ['expired'], [issuer]); assert.match(mixed, /^The certificate of .* Yes, Test Trust/)
  // Readings that agree keep the yes or no, except on "expired", whose direction is not certain.
  assert.match(await both(good, whole, whole), /^Yes, the certificate/); assert.match(await both(old, whole, whole), /^No, the certificate/)
  assert.match(await both(good, ['expired'], ['expired']), /^It has not expired/); assert.match(await both(old, ['expired'], ['expired']), /^It expired on/)
})

test('readings that differ in what is looked up or compared still split', () => {
  const f = (more, ...claims) => cert.key({ topic: 'certificate_check', hosts: ['github.com'], port: null, claims, more: false, ...more }), valid = { about: 'valid', value: null, compare: 'is' }, base = f({}, valid)
  const c = (about, value, compare = 'is') => ({ about, value, compare })
  for (const other of [f({ hosts: ['gitlab.com'] }, valid), f({ port: 8443 }, valid), f({ more: true }, valid), ...[c('issuer', 'DigiCert'), c('valid_to', '2027-03'), c('valid_from', '2026'), c('days_left', '30', 'by'), c('days_left', null, 'by'), c('self_signed', null)].map(x => f({}, valid, x))]) assert.notEqual(other, base)
  assert.notEqual(f({}, c('issuer', 'DigiCert')), f({}, c('issuer', 'Sectigo'))); assert.notEqual(f({}, c('valid_to', '2027-03')), f({}, c('valid_to', '2027-04'))); assert.notEqual(f({}, c('days_left', '30', 'by')), f({}, c('days_left', '30', 'from')))
})

// Runs with the clock some days ahead, so that no list or issuer is remembered from before.
let ahead = 0
const later = async f => { const now = Date.now, shift = (ahead += 4) * DAY; Date.now = () => now() + shift; try { return await f() } finally { Date.now = now } }
const from = async (answer, f) => { const usual = http.request, port = await listen(http.createServer(answer)); http.request = (o, done) => realRequest({ ...o, port }, done); try { return await later(f) } finally { http.request = usual } }
const quick = async (limit, f) => { const usual = io.limit; io.limit = limit; try { return await f() } finally { io.limit = usual } }

test('a cut off or damaged list is not remembered', async () => {
  const port = await serve(['revoked', 'inter']), changed = Buffer.from(LIST); changed[60] ^= 1
  for (const bad of [LIST.subarray(0, 150), changed, Buffer.from('<html>busy</html>')]) {
    let n = 0
    // Without a length and closed at the end, a reply that was cut off looks complete.
    const r = await from((req, res) => { if (req.url !== '/list.crl') { res.writeHead(404); return res.end() } res.writeHead(200, { connection: 'close' }); res.write(n++ ? LIST : bad); res.end() }, () => at(port))
    assert.deepEqual([r.revocation, r.reason, n], ['revoked', 'revoked', 2])
  }
})

test('one answer counts the days since the end in one way', async () => {
  io.now = () => Date.UTC(2026, 0, 11, 12)
  const r = await at(await serve(['expired', 'inter']), undefined, [{ about: 'days_left', value: '5', compare: 'by' }])
  assert.deepEqual([...r.answer.matchAll(/(\d+) days ago/g)].map(m => m[1]), ['10', '10']); assert.equal(r.days_left, -10)
  io.now = () => Date.UTC(2026, 0, 1, 12)
  const same = await at(await serve(['expired', 'inter']), undefined, [{ about: 'days_left', value: '5', compare: 'from' }])
  assert.equal(same.days_left, 0); assert.match(same.answer, /^No, it expired 0 days ago/)
})

test('all attempts for one question share one time limit', { timeout: 30000 }, async () => {
  const silent = await listen(net.createServer(s => s.on('error', () => {}))), stalled = (req, res) => { res.writeHead(200); res.write('0') }
  dns['good.example.com'] = { 4: ['127.0.0.1'], 6: ['127.0.0.1'] }
  const timed = async f => { const start = realNow(), r = await quick(1500, f); assert.ok(realNow() - start < 2500, `${realNow() - start} ms`); return r }
  assert.equal((await timed(() => at(silent))).status, 'cannot_determine')
  let r = await timed(async () => from(stalled, async () => at(await serve(['good'])))); assert.deepEqual([r.certificate_valid, r.reason], [false, 'untrusted_chain']); assert.match(r.answer, /its issuer could not be asked/)
  r = await timed(async () => from(stalled, async () => at(await serve(['good', 'inter'])))); assert.deepEqual([r.certificate_valid, r.revocation], [true, 'not_checked'])
  const usual = io.lookup; io.lookup = () => new Promise(() => {})
  try { r = await timed(() => at(443)); assert.match(r.answer, /could not be looked up just now/) } finally { io.lookup = usual }
})

test('the IPv6 fallback passes the same address rule', async () => {
  // Only 127.0.0.2 has the server; 127.0.0.1 refuses the connection.
  const server = tls.createServer({ key: KEY, cert: C.good + C.inter }).on('tlsClientError', () => {}); let hits = 0; server.on('connection', () => hits++)
  open.push(server); const port = await new Promise(r => server.listen(0, '127.0.0.2', () => r(server.address().port)))
  dns['good.example.com'] = { 4: ['127.0.0.1'], 6: ['127.0.0.2', '::1', 'fe80::1'] }
  let r = await at(port); assert.equal(r.status, 'cannot_determine'); assert.equal(hits, 0)
  const usual = io.isPublic; io.isPublic = ip => ip === '127.0.0.2' || usual(ip)
  try { r = await at(port); assert.equal(r.certificate_valid, true); assert.equal(hits, 1) } finally { io.isPublic = usual }
})

test('a missing issuer is not fetched from a private address', async () => {
  dns['ca.example.com'] = { 4: ['192.168.0.10'], 6: ['::1'] }; files.set('ca.example.com/inter.der', x('inter').raw)
  const r = await later(async () => at(await serve(['good']))); assert.equal(r.reason, 'untrusted_chain'); assert.deepEqual(asked, [])
})

test('a list above 12 MB is not read', async () => {
  const port = await serve(['good', 'inter']), pad = size => (req, res) => { if (req.url !== '/list.crl') { res.writeHead(404); return res.end() } res.writeHead(200); res.write(LIST); res.end(Buffer.alloc(size - LIST.length)) }
  assert.equal((await from(pad(12000001), () => at(port))).revocation, 'not_checked')
  assert.equal((await from(pad(12000000), () => at(port))).revocation, 'good')
})

test('the certificate is read only once from a connection', async () => {
  // Node.js 24.21 gives the certificates on the first call for a connection and nothing on the next.
  const proto = tls.TLSSocket.prototype, usual = proto.getPeerX509Certificate, done = new WeakSet()
  proto.getPeerX509Certificate = function () { if (done.has(this)) return undefined; done.add(this); return usual.call(this) }
  try {
    for (const [chain, more, valid] of [[['good', 'inter'], { staple: OCSP.good }, true], [['good', 'inter'], {}, true], [['good', 'inter'], { maxVersion: 'TLSv1.2' }, true], [['self'], {}, false], [['good', 'inter'], { requestCert: true, rejectUnauthorized: true, maxVersion: 'TLSv1.2' }, true]]) {
      const r = await at(await serve(chain, more)); assert.deepEqual([r.status, r.certificate_valid], ['answered', valid])
    }
  } finally { proto.getPeerX509Certificate = usual }
})

test('a claim without a value never rejects a reading or splits the readers', async () => {
  const f = claims => ({ topic: 'certificate_check', hosts: ['github.com'], port: null, claims, more: false }), q = 'Who issued the certificate of github.com and until when is it valid?'
  for (const about of ['valid', 'expired', 'self_signed', 'trusted', 'name_matches', 'revoked', 'issuer', 'valid_from', 'valid_to', 'days_left']) assert.equal(cert.check(f([{ about, value: null, compare: 'is' }]), q), null, about)
  for (const about of ['issuer', 'valid_from', 'valid_to']) assert.equal(cert.key(f([{ about, value: null, compare: 'is' }])), cert.key(f([])), about)
  const port = await serve(['good', 'inter'])
  for (const about of ['issuer', 'valid_from', 'valid_to']) { const r = await at(port, undefined, [{ about, value: null, compare: 'is' }]); assert.match(r.answer, /^Yes, the certificate .*Test Trust, Inc\. \(Test Issuer\) issued it.*2025-01-01 to 2125-01-01/) }
  assert.ok(cert.check(f([{ about: 'issuer', value: 'DigiCert', compare: 'is' }]), q)); assert.ok(cert.check(f([{ about: 'valid_to', value: '2031', compare: 'is' }]), q))
})

test('a question that is only a host is read by code', () => {
  for (const [q, host, port] of [['github.com:8443', 'github.com', 8443], ['github.com', 'github.com', 443], [' https://github.com:8443/a?b=1 ', 'github.com', 8443], ['münchen.de', 'xn--mnchen-3ya.de', 443], ['github.com:8443?', 'github.com', 8443]]) {
    const d = direct({ query: q }), read = [{ hosts: ['github.com'], port: 8443 }, { hosts: [q.trim()], port: null }, { hosts: [q.trim()], port: null, topic: 'other', claims: [{ about: 'self_signed', value: null, compare: 'is' }] }].map(m => ({ topic: 'certificate_check', claims: [], more: false, ...m }))
    assert.deepEqual(hostOf(d.hosts[0], d.port ?? undefined), { host, port }, q); assert.deepEqual([d.claims, d.note], [[], ''])
    for (const f of read) assert.equal(cert.check(f, q), null, q)
    assert.equal(new Set(read.map(cert.key)).size, 1, q); assert.deepEqual(hostOf(read[0].hosts[0], read[0].port ?? undefined), { host, port }, q)
  }
  for (const query of ['Is github.com valid?', 'github.comの証明書は有効ですか?', 'github.com gitlab.com', 'a@github.com', 'hello', '']) assert.equal(direct({ query }), null, query)
})
