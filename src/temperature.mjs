import { invalid, unknown, answered, judge, SourceError } from './lib.mjs'
import { S, CLAIM, CLAIM_GUIDE, inText, numberInText } from './reader.mjs'

// Current air temperature at a named place. For a city or latitude,longitude it leads with the MET Norway locationforecast
// model estimate at the city centre (api.met.no, CC BY 4.0, https://www.met.no) and gives the nearest airport station's
// observation as the second fact; for an airport name or an ICAO/IATA code, or when MET Norway cannot be read, it leads with
// the airport METAR report of the NOAA/NWS Aviation Weather Center (aviationweather.gov, US Government public domain).
// A place is mapped to a reporting station with a built-in list joining the OurAirports airport list (public domain,
// https://ourairports.com/data/, downloaded 2026-12-28) to the Aviation Weather Center station list (stations.cache.json,
// public domain), keeping the airports that issue METARs. City-centre coordinates come from the GeoNames cities500 dump
// (CC BY 4.0). Station fields on each line: ICAO|IATA|municipality|country|region|airport name|latitude|longitude|station priority|size|scheduled.
const STATIONS_TEXT = `AGGC|CHY|Choiseul Bay|SB|SB-CH|Choiseul Bay Airport|-6.712|156.396|3|small|1
AGGH|HIR|Honiara|SB|SB-GU|Honiara International Airport|-9.428|160.055|0|large|1
AGGL|SCZ|Santa Cruz/Graciosa Bay/Luova|SB|SB-TE|Santa Cruz/Graciosa Bay/Luova Airport|-10.720|165.795|3|small|1
AGGM|MUA|Munda|SB|SB-WE|Munda Airport|-8.328|157.263|2|medium|1
ANYN|INU|Yaren|NR|NR-14|Nauru International Airport|-0.548|166.920|1|medium|1
AYGN|GUR|Gurney|PG|PG-MBA|Gurney Airport|-10.311|150.334|3|medium|1
AYMD|MAG|Madang|PG|PG-MPM|Madang Airport|-5.207|145.789|9|medium|1
AYMH|HGU|Mount Hagen|PG|PG-WHM|Mount Hagen Kagamuga Airport|-5.828|144.299|3|medium|1
AYMO|MAS|Manus Island|PG|PG-MRL|Momote Airport|-2.062|147.424|1|medium|1
AYNZ|LAE|Lae|PG|PG-MPL|Nadzab Tomodachi International Airport|-6.568|146.727|2|large|1
AYPY|POM|Port Moresby|PG|PG-NCD|Port Moresby Jacksons International Airport|-9.443|147.220|1|large|1
AYVN|VAI|Vanimo|PG|PG-SAN|Vanimo Airport|-2.693|141.303|3|medium|1
AYWK|WWK|Wewak|PG|PG-ESW|Wewak International Airport|-3.584|143.669|1|medium|1
BGAA|JEG|Aasiaat|GL|GL-QK|Aasiaat Airport|68.722|-52.785|4|medium|1
BGAM|AGM|Tasiilaq|GL|GL-SE|Tasiilaq Heliport|65.612|-37.618|9|heliport|1
BGAS|QUW|Ammassivik|GL|GL-KU|Ammassivik Heliport|60.597|-45.382|9|heliport|1
BGAT|QGQ|Attu|GL|GL-QK|Attu Heliport|67.941|-53.622|9|heliport|1
BGBW|UAK|Narsarsuaq|GL|GL-KU|Narsarsuaq Airport|61.160|-45.425|0|heliport|1
BGCO|CNP|Neerlerit Inaat|GL|GL-SE|Neerlerit Inaat Airport|70.743|-22.650|1|medium|1
BGDB||Daneborg|GL|GL-NE|Daneborg Heliport|74.298|-20.230|9|heliport|0
BGDH||Danmarkshavn|GL|GL-NE|Danmarkshavn Landing Strip|76.767|-18.667|9|small|0
BGGD|JGR|Kangilinnguit|GL|GL-SE|Kangilinnguit Heliport|61.229|-48.097|9|heliport|1
BGGH|GOH|Nuuk|GL|GL-SE|Nuuk International Airport|64.191|-51.679|1|large|1
BGJN|JAV|Ilulissat|GL|GL-AV|Ilulissat Airport|69.246|-51.052|2|large|1
BGKK|KUS|Kulusuk|GL|GL-SE|Kulusuk Airport|65.574|-37.124|1|medium|1
BGKT|QJE|Kitsissuarsuit|GL|GL-QK|Kitsissuarsuit Heliport|68.858|-53.123|9|heliport|1
BGMQ|JSU|Maniitsoq|GL|GL-QA|Maniitsoq Airport|65.412|-52.939|3|small|1
BGPC||Ikerasassuaq|GL|GL-KU|Ikerasassuaq Heliport|60.057|-43.160|9|heliport|0
BGPT|JFR|Paamiut|GL|GL-SE|Paamiut Airport|62.015|-49.671|3|small|1
BGQO|JJU|Qaqortoq|GL|GL-KU|Qaqortoq Airport|60.764|-46.065|6|medium|1
BGQQ|NAQ|Qaanaaq|GL|GL-AV|Qaanaaq Airport|77.489|-69.389|1|medium|1
BGSC|OBY|Ittoqqortoormiit|GL|GL-SE|Ittoqqortoormiit Heliport|70.488|-21.972|9|heliport|1
BGSF|SFJ|Kangerlussuaq|GL|GL-QA|Kangerlussuaq International Airport|67.010|-50.715|0|medium|1
BGSS|JHS|Sisimiut|GL|GL-QA|Sisimiut Airport|66.951|-53.729|3|medium|1
BGTL|THU|Pituffik|GL|GL-AV|Pituffik Space Base|76.531|-68.701|3|medium|0
BGUK|JUV|Upernavik|GL|GL-AV|Upernavik Airport|72.790|-56.131|0|small|1
BGUQ|JQA|Uummannaq|GL|GL-AV|Qaarsut Airport|70.734|-52.696|3|small|1
BIAR|AEY|Akureyri|IS|IS-6|Akureyri International Airport|65.657|-18.072|3|large|1
BIBD|BIU|Bildudalur|IS|IS-4|Bildudalur Airport|65.641|-23.546|4|medium|0
BIEG|EGS|Egilsstaðir|IS|IS-7|Egilsstaðir Airport|65.283|-14.401|1|medium|1
BIGJ|GJR|Gjögur|IS|IS-4|Gjögur Airport|65.995|-21.327|3|small|0
BIGR|GRY|Grímsey/Sandvík|IS|IS-6|Grímsey Airport|66.546|-18.017|4|medium|1
BIHN|HFN|Höfn|IS|IS-8|Hornafjörður Airport|64.296|-15.227|4|medium|1
BIHU|HZK|Húsavík|IS|IS-6|Húsavík Airport|65.952|-17.426|6|medium|0
BIIS|IFJ|Ísafjörður|IS|IS-4|Ísafjörður Airport|66.058|-23.135|3|medium|1
BIKF|KEF|Reykjavík|IS|IS-2|Keflavik International Airport|63.985|-22.606|0|large|1
BIRG|RFN|Raufarhöfn|IS|IS-6|Raufarhöfn Airport|66.406|-15.918|9|small|0
BIRK|RKV|Reykjavík|IS|IS-1|Reykjavík Domestic Airport|64.129|-21.938|6|medium|1
BIST|SYK|Stykkishólmur|IS|IS-3|Stykkishólmur Airport|65.059|-22.765|9|small|0
BITN|THO|Þórshöfn|IS|IS-6|Þórshöfn Airport|66.218|-15.335|3|small|1
BIVM|VEY|Vestmannaeyjar|IS|IS-8|Vestmannaeyjar Airport|63.424|-20.279|4|medium|0
BIVO|VPN|Vopnafjörður|IS|IS-7|Vopnafjörður Airport|65.721|-14.851|4|medium|1
BKPR|PRN|Prishtina|XK|XK-01|Priština Adem Jashari International Airport|42.573|21.036|4|large|1
CBBC|ZEL|Bella Bella|CA|CA-BC|Bella Bella (Campbell Island) Airport|52.185|-128.157|3|medium|1
CWCV||San Rafael Island|CA|CA-BC|Nootka Lightstation Helipad|49.592|-126.616|9|heliport|0
CWFM||Chatham Point|CA|CA-BC|Chatham Point Light Station Helipad|50.333|-125.445|9|heliport|0
CWIF||Kains Island|CA|CA-BC|Quatsino Light Station Helipad|50.442|-128.031|9|heliport|0
CWJC||Ennadai|CA|CA-NU|Ennadai Lake Airport|61.133|-100.900|1|small|0
CWOB||Brevoort Island|CA|CA-NU|Brevoort Island Airstrip|63.325|-64.154|3|small|0
CWZM||Sarah Island|CA|CA-BC|Boat Bluff Lighthouse Helipad|52.644|-128.525|9|heliport|0
CYAB|YAB|Arctic Bay|CA|CA-NU|Arctic Bay Airport|73.006|-85.046|7|small|1
CYAD|YAR|La Grande-3|CA|CA-QC|La Grande-3 Airport|53.572|-76.196|3|small|0
CYAH|YAH|La Grande-4|CA|CA-QC|La Grande-4 Airport|53.755|-73.675|2|medium|0
CYAM|YAM|Sault Ste Marie|CA|CA-ON|Sault Ste Marie Airport|46.483|-84.508|6|medium|1
CYAS|YKG|Kangirsuk|CA|CA-QC|Kangirsuk Airport|60.027|-69.999|3|small|1
CYAT|YAT|Attawapiskat|CA|CA-ON|Attawapiskat Airport|52.928|-82.432|3|small|1
CYAW||Halifax|CA|CA-NS|CFB Shearwater Heliport|44.637|-63.502|5|heliport|0
CYAY|YAY|St. Anthony|CA|CA-NL|St. Anthony Airport|51.392|-56.083|2|medium|1
CYAZ|YAZ|Tofino|CA|CA-BC|Tofino / Long Beach Airport|49.080|-125.776|3|medium|1
CYBB|YBB|Kugaaruk|CA|CA-NU|Kugaaruk Airport|68.536|-89.806|2|small|1
CYBC|YBC|Baie-Comeau|CA|CA-QC|Baie-Comeau Airport|49.133|-68.204|2|medium|1
CYBD|QBC|Bella Coola|CA|CA-BC|Bella Coola Airport|52.388|-126.596|3|medium|1
CYBG|YBG|Saguenay|CA|CA-QC|Saguenay-Bagotville Airport|48.330|-70.992|3|medium|1
CYBK|YBK|Baker Lake|CA|CA-NU|Baker Lake Airport|64.299|-96.078|1|medium|1
CYBL|YBL|Campbell River|CA|CA-BC|Campbell River Airport|49.951|-125.271|5|medium|1
CYBN||Borden|CA|CA-ON|CFB Borden Heliport|44.272|-79.912|6|heliport|0
CYBQ|XTL|Tadoule Lake|CA|CA-MB|Tadoule Lake Airport|58.706|-98.511|2|small|1
CYBR|YBR|Brandon|CA|CA-MB|Brandon Municipal Airport|49.910|-99.952|3|medium|1
CYBU||Nipawin|CA|CA-SK|Nipawin Airport|53.333|-104.008|7|medium|0
CYBV|YBV|Berens River|CA|CA-MB|Berens River Airport|52.359|-97.018|3|small|1
CYBW||Calgary|CA|CA-AB|Calgary / Springbank Airport|51.104|-114.369|6|medium|0
CYBX|YBX|Blanc-Sablon|CA|CA-QC|Lourdes-de-Blanc-Sablon Airport|51.444|-57.185|3|medium|1
CYCA|YRF|Cartwright|CA|CA-NL|Cartwright Airport|53.683|-57.042|0|small|1
CYCB|YCB|Cambridge Bay|CA|CA-NU|Cambridge Bay Airport|69.108|-105.138|0|medium|1
CYCD|YCD|Nanaimo|CA|CA-BC|Nanaimo Airport|49.055|-123.870|5|medium|1
CYCG|YCG|Castlegar|CA|CA-BC|Castlegar/West Kootenay Regional Airport|49.296|-117.632|3|medium|1
CYCK|XCM|Chatham-Kent|CA|CA-ON|Chatham Kent Airport|42.306|-82.082|6|small|0
CYCO|YCO|Kugluktuk|CA|CA-NU|Kugluktuk Airport|67.816|-115.143|1|small|1
CYCP||Blue River|CA|CA-BC|Blue River Airport|52.117|-119.283|3|medium|0
CYCQ|YCQ|Chetwynd|CA|CA-BC|Chetwynd Airport|55.687|-121.627|4|medium|0
CYCS|YCS|Chesterfield Inlet|CA|CA-NU|Chesterfield Inlet Airport|63.347|-90.731|4|small|1
CYCX|YCX|Oromocto|CA|CA-NB|CFB Gagetown Heliport|45.838|-66.437|6|heliport|0
CYCY|YCY|Clyde River|CA|CA-NU|Clyde River Airport|70.486|-68.517|3|small|1
CYDA|YDA|Dawson City|CA|CA-YT|Dawson City Airport|64.043|-139.128|3|medium|1
CYDB|YDB|Burwash Landing|CA|CA-YT|Burwash Airport|61.371|-139.041|3|medium|0
CYDC||Town of Princeton|CA|CA-BC|Princeton Airport|49.468|-120.511|4|small|0
CYDF|YDF|Deer Lake|CA|CA-NL|Deer Lake Airport|49.208|-57.396|3|medium|1
CYDL|YDL|Dease Lake|CA|CA-BC|Dease Lake Airport|58.422|-130.032|6|small|1
CYDN|YDN|Dauphin|CA|CA-MB|Dauphin Barker Airport|51.101|-100.052|3|medium|1
CYDP|YDP|Nain|CA|CA-NL|Nain Airport|56.551|-61.682|4|small|1
CYDQ|YDQ|Dawson Creek|CA|CA-BC|Dawson Creek Airport|55.741|-120.183|4|medium|0
CYED||Edmonton|CA|CA-AB|Edmonton (CFB Namao) Heliport|53.668|-113.473|6|heliport|0
CYEG|YEG|Edmonton|CA|CA-AB|Edmonton International Airport|53.310|-113.580|2|large|1
CYEK|YEK|Arviat|CA|CA-NU|Arviat Airport|61.094|-94.071|2|small|1
CYEL|YEL|Elliot Lake|CA|CA-ON|Elliot Lake Municipal Airport|46.351|-82.561|9|medium|0
CYEN|YEN|Estevan|CA|CA-SK|Estevan Airport|49.210|-102.966|3|medium|0
CYER|YER|Fort Severn|CA|CA-ON|Fort Severn Airport|56.019|-87.676|1|small|1
CYET|YET|Edson|CA|CA-AB|Edson Airport|53.579|-116.465|3|medium|0
CYEU|YEU|Eureka|CA|CA-NU|Eureka Airport|79.995|-85.814|9|small|0
CYEV|YEV|Inuvik|CA|CA-NT|Inuvik Mike Zubko Airport|68.304|-133.483|0|medium|1
CYFB|YFB|Iqaluit|CA|CA-NU|Iqaluit Airport|63.756|-68.556|0|medium|1
CYFC|YFC|Fredericton|CA|CA-NB|Fredericton International Airport|45.869|-66.530|3|medium|1
CYFO|YFO|Flin Flon|CA|CA-MB|Flin Flon Airport|54.678|-101.682|4|small|1
CYFR|YFR|Fort Resolution|CA|CA-NT|Fort Resolution Airport|61.181|-113.690|3|medium|0
CYFS|YFS|Fort Simpson|CA|CA-NT|Fort Simpson Airport|61.760|-121.237|1|medium|1
CYFT|YMN|Makkovik|CA|CA-NL|Makkovik Airport|55.077|-59.188|4|small|1
CYGE||Golden|CA|CA-BC|Golden Airport|51.299|-116.982|4|medium|0
CYGH|YGH|Fort Good Hope|CA|CA-NT|Fort Good Hope Airport|66.241|-128.648|3|small|1
CYGK|YGK|Kingston|CA|CA-ON|Kingston Norman Rogers Airport|44.225|-76.597|4|medium|0
CYGL|YGL|La Grande Rivière|CA|CA-QC|La Grande Rivière Airport|53.625|-77.704|2|medium|1
CYGM|YGM|Gimli|CA|CA-MB|Gimli Industrial Park Airport|50.628|-97.043|9|medium|0
CYGP|YGP|Gaspé|CA|CA-QC|Michel-Pouliot Gaspé Airport|48.775|-64.482|1|medium|1
CYGQ|YGQ|Geraldton|CA|CA-ON|Geraldton Greenstone Regional Airport|49.778|-86.939|3|medium|0
CYGR|YGR|Les Îles-de-la-Madeleine|CA|CA-QC|Îles-de-la-Madeleine Airport|47.425|-61.779|6|medium|1
CYGT|YGT|Igloolik|CA|CA-NU|Igloolik Airport|69.365|-81.816|4|small|1
CYGV|YGV|Havre-Saint-Pierre|CA|CA-QC|Havre-Saint-Pierre Airport|50.282|-63.611|4|medium|1
CYGW|YGW|Kuujjuarapik|CA|CA-QC|Kuujjuarapik Airport|55.282|-77.765|0|medium|1
CYGX|YGX|Gillam|CA|CA-MB|Gillam Airport|56.357|-94.712|2|small|1
CYHA|YQC|Quaqtaq|CA|CA-QC|Quaqtaq Airport|61.046|-69.618|3|small|1
CYHB|YHB|Hudson Bay|CA|CA-SK|Hudson Bay Airport|52.817|-102.311|9|small|0
CYHD|YHD|Dryden|CA|CA-ON|Dryden Regional Airport|49.832|-92.744|4|medium|0
CYHE|YHE|Hope|CA|CA-BC|Hope Airport / FVRD Regional Airpark|49.369|-121.495|3|small|0
CYHH|YNS|Nemiscau|CA|CA-QC|Nemiscau Airport|51.691|-76.136|3|small|1
CYHI|YHI|Ulukhaktok|CA|CA-NT|Ulukhaktok Holman Airport|70.763|-117.806|2|small|1
CYHK|YHK|Gjoa Haven|CA|CA-NU|Gjoa Haven Airport|68.636|-95.850|3|small|1
CYHM|YHM|Hamilton|CA|CA-ON|John C. Munro Hamilton International Airport|43.171|-79.929|5|large|1
CYHU|YHU|Montréal|CA|CA-QC|Montréal / Saint-Hubert Metropolitan Airport|45.518|-73.417|5|medium|1
CYHY|YHY|Hay River|CA|CA-NT|Hay River / Merlyn Carter Airport|60.840|-115.783|3|medium|1
CYHZ|YHZ|Halifax|CA|CA-NS|Halifax / Stanfield International Airport|44.881|-63.509|0|large|1
CYID|YDG|Digby|CA|CA-NS|Digby / Annapolis Regional Airport|44.546|-65.785|9|medium|0
CYIK|YIK|Ivujivik|CA|CA-QC|Ivujivik Airport|62.417|-77.925|3|small|1
CYIN||Clinton|CA|CA-BC|Clinton/Bleibler Ranch Aerodrome|51.267|-121.686|6|small|0
CYIO|YIO|Pond Inlet|CA|CA-NU|Pond Inlet Airport|72.689|-77.969|3|small|1
CYIV|YIV|Island Lake|CA|CA-MB|Island Lake Airport|53.857|-94.654|2|medium|1
CYJF|YJF|Fort Liard|CA|CA-NT|Fort Liard Airport|60.236|-123.469|3|medium|0
CYKA|YKA|Kamloops|CA|CA-BC|Kamloops John Moose Fulton Field Regional Airport|50.703|-120.449|3|medium|1
CYKD|LAK|Aklavik|CA|CA-NT|Aklavik/Freddie Carmichael Airport|68.223|-135.006|4|small|1
CYKF|YKF|Breslau|CA|CA-ON|Region of Waterloo International Airport|43.461|-80.379|5|medium|1
CYKG|YWB|Kangiqsujuaq|CA|CA-QC|Kangiqsujuaq (Wakeham Bay) Airport|61.589|-71.929|2|small|1
CYKJ|YKJ|Key Lake|CA|CA-SK|Key Lake Airport|57.256|-105.618|1|medium|0
CYKL|YKL|Schefferville|CA|CA-QC|Schefferville Airport|54.805|-66.805|2|medium|1
CYKO|AKV|Akulivik|CA|CA-QC|Akulivik Airport|60.819|-78.149|3|small|1
CYKP|YOG|Ogoki Post|CA|CA-ON|Ogoki Post Airport|51.659|-85.902|3|small|1
CYKQ|YKQ|Waskaganish|CA|CA-QC|Waskaganish Airport|51.473|-78.758|4|small|1
CYKY|YKY|Kindersley|CA|CA-SK|Kindersley Airport|51.518|-109.181|3|medium|0
CYLA|YPJ|Aupaluk|CA|CA-QC|Aupaluk Airport|59.297|-69.600|4|small|1
CYLC|YLC|Kimmirut|CA|CA-NU|Kimmirut Airport|62.848|-69.878|3|small|1
CYLD|YLD|Chapleau|CA|CA-ON|Chapleau Airport|47.820|-83.347|3|medium|0
CYLH|YLH|Lansdowne House|CA|CA-ON|Lansdowne House Airport|52.196|-87.934|3|small|1
CYLJ|YLJ|Meadow Lake|CA|CA-SK|Meadow Lake Airport|54.125|-108.523|3|medium|0
CYLK|YSG|Lutselk'e|CA|CA-NT|Lutselk'e Airport|62.418|-110.683|3|small|1
CYLL|YLL|Lloydminster|CA|CA-AB|Lloydminster Airport|53.309|-110.073|3|medium|1
CYLT|YLT|Alert|CA|CA-NU|Alert Airport|82.517|-62.283|1|medium|0
CYLU|XGR|Kangiqsualujjuaq|CA|CA-QC|Kangiqsualujjuaq (Georges River) Airport|58.711|-65.993|3|small|1
CYLW|YLW|Kelowna|CA|CA-BC|Kelowna International Airport|49.956|-119.378|4|large|1
CYMA|YMA|Mayo|CA|CA-YT|Mayo Airport|63.616|-135.868|1|medium|0
CYMH|YMH|Mary's Harbour|CA|CA-NL|Mary's Harbour Airport|52.303|-55.847|4|small|1
CYMJ|YMJ|Moose Jaw|CA|CA-SK|Moose Jaw Air Vice Marshal C. M. McEwen Airport|50.330|-105.559|4|medium|0
CYMM|YMM|Fort McMurray|CA|CA-AB|Fort McMurray International Airport|56.653|-111.222|2|medium|1
CYMO|YMO|Moosonee|CA|CA-ON|Moosonee Airport|51.291|-80.608|1|medium|1
CYMT|YMT|Chibougamau|CA|CA-QC|Chapais Airport|49.772|-74.528|2|medium|1
CYMU|YUD|Umiujaq|CA|CA-QC|Umiujaq Airport|56.536|-76.518|3|small|1
CYMX|YMX|Montréal|CA|CA-QC|Montreal Mirabel International Airport|45.680|-74.039|5|medium|1
CYNA|YNA|Natashquan|CA|CA-QC|Natashquan Airport|50.190|-61.789|2|medium|1
CYNC|YNC|Wemindji|CA|CA-QC|Wemindji Airport|53.011|-78.831|4|small|1
CYND|YND|Gatineau|CA|CA-QC|Ottawa / Gatineau Airport|45.522|-75.564|5|medium|1
CYNE|YNE|Norway House|CA|CA-MB|Norway House Airport|53.958|-97.844|3|small|1
CYNM|YNM|Matagami|CA|CA-QC|Matagami Airport|49.762|-77.803|3|medium|0
CYOA|YOA|Ekati|CA|CA-NT|Ekati Airport|64.699|-110.615|3|medium|0
CYOC|YOC|Old Crow|CA|CA-YT|Old Crow Airport|67.571|-139.839|2|small|1
CYOD|YOD|Cold Lake|CA|CA-AB|CFB Cold Lake|54.405|-110.279|4|medium|0
CYOJ|YOJ|High Level|CA|CA-AB|High Level Airport|58.621|-117.165|2|medium|1
CYOO|YOO|Oshawa|CA|CA-ON|Oshawa Executive Airport|43.923|-78.895|4|medium|0
CYOW|YOW|Ottawa|CA|CA-ON|Ottawa Macdonald-Cartier International Airport|45.322|-75.669|1|large|1
CYOY||Valcartier|CA|CA-QC|C J.H.L.(Joe) Lecomte) Heliport|46.903|-71.504|6|heliport|0
CYPA|YPA|Prince Albert|CA|CA-SK|Prince Albert Glass Field|53.214|-105.673|2|medium|1
CYPC|YPC|Paulatuk|CA|CA-NT|Paulatuk (Nora Aliqatchialuk Ruben) Airport|69.361|-124.075|4|small|1
CYPD|YPS|Port Hawkesbury|CA|CA-NS|Port Hawkesbury Airport|45.657|-61.368|5|medium|0
CYPE|YPE|Peace River|CA|CA-AB|Peace River Airport|56.227|-117.447|3|medium|1
CYPG|YPG|Portage la Prairie|CA|CA-MB|Portage-la-Prairie / Southport Airport|49.903|-98.274|4|medium|0
CYPH|YPH|Inukjuak|CA|CA-QC|Inukjuak Airport|58.472|-78.077|1|small|1
CYPL|YPL|Pickle Lake|CA|CA-ON|Pickle Lake Airport|51.446|-90.214|1|medium|1
CYPO|YPO|Peawanuck|CA|CA-ON|Peawanuck Airport|54.988|-85.443|3|small|1
CYPQ|YPQ|Peterborough|CA|CA-ON|Peterborough Regional Airport|44.232|-78.362|4|medium|1
CYPR|YPR|Prince Rupert|CA|CA-BC|Prince Rupert Airport|54.286|-130.445|0|medium|1
CYPW|YPW|Powell River|CA|CA-BC|Powell River Airport|49.834|-124.500|6|medium|1
CYPX|YPX|Puvirnituq|CA|CA-QC|Puvirnituq Airport|60.051|-77.287|4|medium|1
CYPY|YPY|Fort Chipewyan|CA|CA-AB|Fort Chipewyan Airport|58.767|-111.117|3|medium|1
CYQA|YQA|Gravenhurst|CA|CA-ON|Muskoka Airport|44.975|-79.307|4|medium|1
CYQB|YQB|Quebec|CA|CA-QC|Quebec Jean Lesage International Airport|46.791|-71.393|2|large|1
CYQD|YQD|The Pas|CA|CA-MB|The Pas Airport|53.971|-101.091|3|medium|1
CYQF|YQF|Springbrook|CA|CA-AB|Red Deer Regional Airport|52.182|-113.894|4|medium|0
CYQG|YQG|Windsor|CA|CA-ON|Windsor International Airport|42.276|-82.956|6|large|1
CYQH|YQH|Watson Lake|CA|CA-YT|Watson Lake Airport|60.117|-128.822|1|medium|1
CYQI|YQI|Yarmouth|CA|CA-NS|Yarmouth Airport|43.827|-66.088|2|medium|0
CYQK|YQK|Kenora|CA|CA-ON|Kenora Airport|49.788|-94.363|3|medium|1
CYQL|YQL|Lethbridge|CA|CA-AB|Lethbridge County Airport|49.630|-112.800|2|medium|1
CYQM|YQM|Moncton|CA|CA-NB|Greater Moncton Roméo LeBlanc International Airport|46.113|-64.677|3|medium|1
CYQQ|YQQ|Comox|CA|CA-BC|Comox Valley International Airport / CFB Comox|49.711|-124.887|3|medium|1
CYQR|YQR|Regina|CA|CA-SK|Regina International Airport|50.432|-104.661|2|medium|1
CYQT|YQT|Thunder Bay|CA|CA-ON|Thunder Bay International Airport|48.372|-89.324|2|medium|1
CYQU|YQU|Grande Prairie|CA|CA-AB|Grande Prairie Airport|55.180|-118.885|2|medium|1
CYQV|YQV|Yorkton|CA|CA-SK|Yorkton Municipal Airport|51.265|-102.462|3|medium|0
CYQW|YQW|North Battleford|CA|CA-SK|North Battleford Airport|52.769|-108.244|3|medium|0
CYQX|YQX|Gander|CA|CA-NL|Gander International Airport|48.936|-54.568|1|medium|1
CYQY|YQY|Sydney|CA|CA-NS|Sydney / J.A. Douglas McCurdy Airport|46.161|-60.050|3|medium|1
CYQZ|YQZ|Quesnel|CA|CA-BC|Quesnel Airport|53.026|-122.510|3|medium|1
CYRA|YRA|Gamètì|CA|CA-NT|Rae Lakes Airport|64.116|-117.310|4|small|1
CYRB|YRB|Resolute Bay|CA|CA-NU|Resolute Bay Airport|74.717|-94.969|0|medium|1
CYRJ|YRJ|Roberval|CA|CA-QC|Roberval Airport|48.520|-72.266|4|medium|1
CYRL|YRL|Red Lake|CA|CA-ON|Red Lake Airport|51.067|-93.793|2|medium|1
CYRQ|YRQ|Trois-Rivières|CA|CA-QC|Trois-Rivières Airport|46.353|-72.679|3|medium|0
CYRT|YRT|Rankin Inlet|CA|CA-NU|Rankin Inlet Airport|62.811|-92.116|1|medium|1
CYRV|YRV|Revelstoke|CA|CA-BC|Revelstoke Airport|50.962|-118.184|3|medium|0
CYSA||Stratford|CA|CA-ON|Stratford Municipal Airport|43.416|-80.934|9|small|0
CYSB|YSB|Sudbury|CA|CA-ON|Sudbury Airport|46.625|-80.799|2|medium|1
CYSC|YSC|Sherbrooke|CA|CA-QC|Sherbrooke Airport|45.439|-71.691|3|medium|0
CYSD|YSD|Ralston|CA|CA-AB|Canadian Forces Base Suffield Heliport|50.276|-111.180|5|heliport|0
CYSF|YSF|Stony Rapids|CA|CA-SK|Stony Rapids Airport|59.250|-105.841|2|medium|1
CYSJ|YSJ|Saint John|CA|CA-NB|Saint John Airport|45.316|-65.890|2|medium|1
CYSK|YSK|Sanikiluaq|CA|CA-NU|Sanikiluaq Airport|56.537|-79.250|3|small|1
CYSL|YSL|Saint-Léonard|CA|CA-NB|Saint-Léonard Airport|47.157|-67.836|5|medium|0
CYSM|YSM|Fort Smith|CA|CA-NT|Fort Smith Airport|60.020|-111.962|1|medium|1
CYSN|YCM|Niagara-on-the-Lake|CA|CA-ON|Niagara District Airport|43.192|-79.172|6|medium|1
CYSP|YSP|Marathon|CA|CA-ON|Marathon Airport|48.755|-86.344|6|medium|0
CYSY|YSY|Sachs Harbour|CA|CA-NT|Sachs Harbour (David Nasogaluak Jr. Saaryuaq) Airport|71.994|-125.243|3|small|1
CYTE|YTE|Kinngait|CA|CA-NU|Cape Dorset Airport|64.230|-76.527|2|small|1
CYTH|YTH|Thompson|CA|CA-MB|Thompson Airport|55.801|-97.864|1|medium|1
CYTL|YTL|Big Trout Lake|CA|CA-ON|Big Trout Lake Airport|53.818|-89.897|2|small|1
CYTN||Trenton|CA|CA-NS|Trenton Airport|45.612|-62.621|9|small|0
CYTQ|YTQ|Tasiujaq|CA|CA-QC|Tasiujaq Airport|58.668|-69.956|3|small|1
CYTR|YTR|Trenton|CA|CA-ON|CFB Trenton|44.119|-77.528|3|medium|0
CYTS|YTS|Timmins|CA|CA-ON|Timmins/Victor M. Power|48.570|-81.377|3|medium|1
CYTZ|YTZ|Toronto|CA|CA-ON|Billy Bishop Toronto City Airport|43.628|-79.396|5|medium|1
CYUB|YUB|Tuktoyaktuk|CA|CA-NT|Tuktoyaktuk / James Gruben Airport|69.433|-133.026|2|small|0
CYUL|YUL|Montréal|CA|CA-QC|Montreal / Pierre Elliott Trudeau International Airport|45.468|-73.742|3|large|1
CYUT|YUT|Repulse Bay|CA|CA-NU|Naujaat Airport|66.521|-86.225|0|small|1
CYUX|YUX|Sanirajak|CA|CA-NU|Hall Beach Airport|68.776|-81.243|1|medium|1
CYUY|YUY|Rouyn-Noranda|CA|CA-QC|Rouyn Noranda Airport|48.206|-78.836|4|medium|1
CYVC|YVC|La Ronge|CA|CA-SK|La Ronge Airport|55.151|-105.262|3|medium|1
CYVL|YCK|Colville Lake|CA|CA-NT|Tommy Kochon Airport|67.020|-126.128|3|small|1
CYVM|YVM|Qikiqtarjuaq|CA|CA-NU|Qikiqtarjuaq Airport|67.547|-64.031|6|small|1
CYVO|YVO|Val-d'Or|CA|CA-QC|Val-d'Or Airport|48.053|-77.783|2|medium|1
CYVP|YVP|Kuujjuaq|CA|CA-QC|Kuujjuaq Airport|58.096|-68.427|1|medium|1
CYVQ|YVQ|Norman Wells|CA|CA-NT|Norman Wells Airport|65.282|-126.798|1|medium|1
CYVR|YVR|Vancouver|CA|CA-BC|Vancouver International Airport|49.194|-123.184|2|large|1
CYVT|YVT|Buffalo Narrows|CA|CA-SK|Buffalo Narrows Airport|55.842|-108.418|3|small|0
CYVV|YVV|Wiarton|CA|CA-ON|Wiarton Airport|44.746|-81.107|3|medium|1
CYWA|YWA|Petawawa|CA|CA-ON|Petawawa Heliport|45.952|-77.319|3|heliport|0
CYWE|YFJ|Wekweètì|CA|CA-NT|Wekweètì Airport|64.191|-114.077|3|small|1
CYWG|YWG|Winnipeg|CA|CA-MB|Winnipeg / James Armstrong Richardson International Airport|49.910|-97.240|0|large|1
CYWH|YWH|Victoria|CA|CA-BC|Victoria Harbour Seaplane Base|48.424|-123.372|6|seaplane_base|1
CYWJ|YWJ|Déline|CA|CA-NT|Déline Airport|65.211|-123.436|3|small|1
CYWK|YWK|Wabush|CA|CA-NL|Wabush Airport|52.922|-66.864|1|medium|1
CYWL|YWL|Williams Lake|CA|CA-BC|Williams Lake Airport|52.183|-122.054|3|medium|1
CYWY|YWY|Wrigley|CA|CA-NT|Wrigley Airport|63.209|-123.437|3|medium|0
CYXC|YXC|Cranbrook|CA|CA-BC|Cranbrook/Canadian Rockies International Airport|49.611|-115.782|3|medium|1
CYXE|YXE|Saskatoon|CA|CA-SK|Saskatoon John G. Diefenbaker International Airport|52.171|-106.701|1|large|1
CYXH|YXH|Medicine Hat|CA|CA-AB|Medicine Hat Regional Airport|50.019|-110.721|3|medium|1
CYXJ|YXJ|Fort Saint John|CA|CA-BC|Fort St John / North Peace Regional Airport|56.238|-120.740|3|medium|1
CYXL|YXL|Sioux Lookout|CA|CA-ON|Sioux Lookout Airport|50.114|-91.905|3|medium|1
CYXN|YXN|Whale Cove|CA|CA-NU|Whale Cove Airport|62.240|-92.598|4|small|1
CYXP|YXP|Pangnirtung|CA|CA-NU|Pangnirtung Airport|66.145|-65.714|3|small|1
CYXQ|YXQ|Beaver Creek|CA|CA-YT|Beaver Creek Airport|62.410|-140.867|5|medium|0
CYXR|YXR|Earlton|CA|CA-ON|Earlton (Timiskaming Regional) Airport|47.697|-79.847|3|medium|0
CYXS|YXS|Prince George|CA|CA-BC|Prince George (International) Airport|53.884|-122.667|1|medium|1
CYXT|YXT|Terrace|CA|CA-BC|Northwest Regional Airport Terrace-Kitimat|54.468|-128.576|3|medium|1
CYXU|YXU|London|CA|CA-ON|London International Airport|43.033|-81.149|3|medium|1
CYXX|YXX|Abbotsford|CA|CA-BC|Abbotsford International Airport|49.025|-122.361|5|medium|1
CYXY|YXY|Whitehorse|CA|CA-YT|Whitehorse / Erik Nielsen International Airport|60.709|-135.066|1|medium|1
CYXZ|YXZ|Wawa|CA|CA-ON|Wawa Airport|47.967|-84.787|3|medium|0
CYYB|YYB|North Bay|CA|CA-ON|North Bay Jack Garland Airport|46.364|-79.423|3|medium|1
CYYC|YYC|Calgary|CA|CA-AB|Calgary International Airport|51.119|-114.010|0|large|1
CYYD|YYD|Smithers|CA|CA-BC|Smithers Airport|54.825|-127.183|2|medium|1
CYYE|YYE|Fort Nelson|CA|CA-BC|Fort Nelson Airport|58.836|-122.597|1|medium|1
CYYF|YYF|Penticton|CA|CA-BC|Penticton Regional Airport|49.463|-119.602|3|medium|1
CYYG|YYG|Charlottetown|CA|CA-PE|Charlottetown Airport|46.289|-63.125|4|medium|1
CYYH|YYH|Taloyoak|CA|CA-NU|Taloyoak Airport|69.547|-93.577|1|small|1
CYYJ|YYJ|Victoria|CA|CA-BC|Victoria International Airport|48.647|-123.428|4|large|1
CYYL|YYL|Lynn Lake|CA|CA-MB|Lynn Lake Airport|56.864|-101.076|2|medium|1
CYYN|YYN|Swift Current|CA|CA-SK|Swift Current Airport|50.292|-107.691|2|medium|0
CYYQ|YYQ|Churchill|CA|CA-MB|Churchill Airport|58.739|-94.065|0|medium|1
CYYR|YYR|Goose Bay|CA|CA-NL|Goose Bay Airport|53.319|-60.426|2|medium|1
CYYT|YYT|St. John's|CA|CA-NL|St. John's International Airport|47.619|-52.752|3|large|1
CYYU|YYU|Kapuskasing|CA|CA-ON|Kapuskasing Airport|49.412|-82.470|3|medium|0
CYYW|YYW|Armstrong|CA|CA-ON|Armstrong Airport|50.290|-88.910|3|medium|0
CYYY|YYY|Mont-Joli|CA|CA-QC|Mont Joli Airport|48.609|-68.208|4|medium|1
CYYZ|YYZ|Toronto|CA|CA-ON|Toronto Pearson International Airport|43.676|-79.629|3|large|1
CYZE|YZE|Gore Bay|CA|CA-ON|Gore Bay Manitoulin Airport|45.885|-82.568|3|medium|0
CYZF|YZF|Yellowknife|CA|CA-NT|Yellowknife International Airport|62.463|-114.440|0|medium|1
CYZG|YZG|Salluit|CA|CA-QC|Salluit Airport|62.179|-75.667|3|small|1
CYZH|YZH|Slave Lake|CA|CA-AB|Slave Lake Airport|55.293|-114.777|1|medium|0
CYZP|YZP|Sandspit|CA|CA-BC|Sandspit Airport|53.254|-131.814|3|medium|1
CYZR|YZR|Sarnia|CA|CA-ON|Chris Hadfield Airport|42.999|-82.309|6|medium|0
CYZS|YZS|Coral Harbour|CA|CA-NU|Coral Harbour Airport|64.193|-83.359|0|medium|1
CYZT|YZT|Port Hardy|CA|CA-BC|Port Hardy Airport|50.681|-127.367|1|medium|1
CYZU|YZU|Whitecourt|CA|CA-AB|Whitecourt Airport|54.144|-115.787|4|medium|1
CYZV|YZV|Sept-Îles|CA|CA-QC|Sept-Îles Airport|50.223|-66.266|3|medium|1
CYZW|YZW|Teslin|CA|CA-YT|Teslin Airport|60.173|-132.743|7|medium|0
CYZX|YZX|Greenwood|CA|CA-NS|CFB Greenwood|44.984|-64.917|4|medium|0
CYZY||Mackenzie|CA|CA-BC|Mackenzie Airport|55.298|-123.134|3|medium|0
CZBF|ZBF|South Tetagouche|CA|CA-NB|Bathurst Airport|47.630|-65.739|4|medium|1
CZEM|ZEM|Eastmain River|CA|CA-QC|Eastmain River Airport|52.226|-78.522|3|small|1
CZFA|ZFA|Faro|CA|CA-YT|Faro Airport|62.208|-133.376|3|medium|0
CZFM|ZFM|Fort Mcpherson|CA|CA-NT|Fort Mcpherson Airport|67.407|-134.860|3|small|1
CZFN|ZFN|Tulita|CA|CA-NT|Tulita Airport|64.909|-125.570|4|small|1
CZMD|MSA|Muskrat Dam|CA|CA-ON|Muskrat Dam Airport|53.441|-91.763|3|small|1
CZMT|ZMT|Masset|CA|CA-BC|Masset Airport|54.028|-132.125|6|medium|1
CZPC|WPC|Pincher Creek|CA|CA-AB|Pincher Creek Airport|49.520|-113.997|3|medium|0
CZSJ|ZSJ|Sandy Lake|CA|CA-ON|Sandy Lake Airport|53.064|-93.344|4|medium|1
CZST|ZST|Stewart|CA|CA-BC|Stewart Airport|55.935|-129.982|3|medium|0
CZUM|ZUM|Churchill Falls|CA|CA-NL|Churchill Falls Airport|53.562|-64.106|3|small|1
CZVL||Edmonton|CA|CA-AB|Edmonton / Villeneuve Airport|53.667|-113.854|6|small|0
DAAD|BUJ|Ouled Sidi Brahim|DZ|DZ-28|Bou Saada Airport|35.333|4.206|3|medium|0
DAAE|BJA|Béjaïa|DZ|DZ-06|Soummam–Abane Ramdane Airport|36.713|5.070|3|large|1
DAAF||Aoulef|DZ|DZ-01|Aoulef Airport|27.062|1.111|9|small|0
DAAG|ALG|Algiers|DZ|DZ-16|Houari Boumediene Airport|36.694|3.215|1|large|1
DAAJ|DJG|Djanet|DZ|DZ-56|Tiska Djanet Airport|24.285|9.464|2|large|1
DAAP|VVZ|Illizi|DZ|DZ-33|Illizi Takhamalt Airport|26.723|8.623|3|medium|1
DAAS|QSF|Sétif|DZ|DZ-19|Ain Arnat Airport|36.178|5.330|4|medium|1
DAAT|TMR|Tamanrasset|DZ|DZ-11|Aguenar – Hadj Bey Akhamok Airport|22.811|5.451|0|large|1
DAAV|GJL|Tahir|DZ|DZ-18|Jijel Ferhat Abbas Airport|36.794|5.874|4|large|1
DAAY|MZW|Mecheria|DZ|DZ-45|Mecheria Airport|33.536|-0.242|2|medium|1
DABB|AAE|Annaba|DZ|DZ-23|Annaba Rabah Bitat Airport|36.827|7.813|3|large|1
DABC|CZL|Constantine|DZ|DZ-25|Mohamed Boudiaf International Airport|36.276|6.620|2|large|1
DABS|TEE|Tébessi|DZ|DZ-12|Cheikh Larbi Tébessi Airport|35.432|8.121|3|medium|1
DABT|BLJ|Batna|DZ|DZ-05|Batna Mostefa Ben Boulaid Airport|35.752|6.309|5|large|1
DAEF||Bordj Omar Driss|DZ|DZ-33|Tin Fouye Tabankort Airport|28.439|7.552|3|small|0
DAEN||Rhoude Nouss|DZ|DZ-33|Rhoud Nouss Airport|29.729|6.711|3|small|0
DAFH|HRM|Hassi R'Mel|DZ|DZ-03|Hassi R'Mel Airport|32.930|3.312|4|medium|0
DAFI||Djelfa|DZ|DZ-17|Tsletsi Airport|34.666|3.351|9|small|0
DAOB|TID|Tiaret|DZ|DZ-14|Abdelhafid Boussouf Bou Chekif Airport|35.341|1.463|2|medium|0
DAOF|TIN|Tindouf|DZ|DZ-37|Tindouf Airport|27.700|-8.167|2|medium|1
DAOI|CFK|Chlef|DZ|DZ-02|Chlef Aboubakr Belkaid International Airport|36.217|1.341|3|large|1
DAOL|TAF|Tafraoui|DZ|DZ-31|Oran Tafraoui Airport|35.542|-0.532|6|medium|0
DAON|TLM|Zenata|DZ|DZ-13|Zenata – Messali El Hadj Airport|35.013|-1.457|4|large|1
DAOO|ORN|Es-Sénia|DZ|DZ-31|Oran Es-Sénia (Ahmed Ben Bella) International Airport|35.621|-0.622|3|large|1
DAOR|CBH|Béchar|DZ|DZ-08|Béchar Boudghene Ben Ali Lotfi Airport|31.646|-2.270|2|medium|1
DAOV|MUW|Ghriss|DZ|DZ-29|Ghriss Airport|35.208|0.147|4|medium|0
DAOY|EBH|El Bayadh|DZ|DZ-32|El Bayadh Airport|33.722|1.093|3|small|1
DATM|BMW|Bordj Badji Mokhtar|DZ|DZ-52|Bordj Badji Mokhtar Airport|21.378|0.927|2|medium|1
DAUA|AZR|Adrar|DZ|DZ-01|Touat-Cheikh Sidi Mohamed Belkebir Airport|27.838|-0.186|1|medium|1
DAUB|BSK|Biskra|DZ|DZ-07|Biskra - Mohamed Khider Airport|34.793|5.739|3|large|1
DAUE|ELG|El Menia|DZ|DZ-50|El Golea Airport|30.581|2.862|2|medium|1
DAUG|GHA|El Atteuf|DZ|DZ-47|Noumérat - Moufdi Zakaria Airport|32.384|3.794|1|medium|1
DAUH|HME|Hassi Messaoud|DZ|DZ-30|Hassi Messaoud-Oued Irara Krim Belkacem Airport|31.673|6.140|4|medium|1
DAUI|INZ|In Salah|DZ|DZ-57|In Salah Airport|27.251|2.512|3|medium|1
DAUK|TGR|Touggourt|DZ|DZ-55|Touggourt Sidi Madhi Airport|33.068|6.089|5|medium|1
DAUL|LOO|Laghouat|DZ|DZ-03|Laghouat - Molay Ahmed Medeghri Airport|33.764|2.928|3|medium|1
DAUO|ELU|Guemar|DZ|DZ-39|Guemar Airport - مطار قمار بالوادي|33.511|6.777|2|medium|1
DAUT|TMX|Timimoun|DZ|DZ-54|Timimoun Airport|29.237|0.276|3|medium|1
DAUU|OGX|Ouargla|DZ|DZ-30|Ain Beida Airport|31.917|5.413|5|medium|1
DAUZ|IAM|In Aménas|DZ|DZ-33|Zarzaitine - In Aménas Airport|28.052|9.643|1|medium|1
DBBB|COO|Cotonou|BJ|BJ-AQ|Cotonou Cadjehoun International Airport|6.357|2.384|3|large|1
DBBC||Bohicon|BJ|BJ-ZO|Bohicon/Cana Airport|7.125|2.047|9|small|0
DBBK|KDC|Kandi|BJ|BJ-AL|Kandi Airport|11.145|2.940|9|small|0
DBBN|NAE|Natitingou|BJ|BJ-AK|Natitingou Airport|10.377|1.361|9|small|0
DBBP|PKO|Parakou|BJ|BJ-BO|Parakou Airport|9.358|2.610|9|small|0
DBBS|SVF|Savé|BJ|BJ-CO|Savé Airport|8.018|2.465|9|small|0
DFCC|OUG|Ouahigouya|BF|BF-YAT|Ouahigouya Airport|13.655|-2.322|9|small|0
DFCP|PUP|Po|BF|BF-NAO|Po Airport|11.179|-1.148|9|small|0
DFEE|DOR|Dori|BF|BF-SEN|Dori Airport|14.022|-0.068|9|small|0
DFEF|FNG|Fada N'gourma|BF|BF-GOU|Fada N'gourma Airport|12.039|0.363|9|small|0
DFFD|OUA|Ouagadougou|BF|BF-KAD|Ouagadougou Thomas Sankara International Airport|12.353|-1.512|2|large|1
DFOD|DGU|Dedougou|BF|BF-MOU|Dedougou Airport|12.459|-3.490|9|small|0
DFOG|XGA|Gaoua|BF|BF-PON|Gaoua Airport|10.384|-3.163|9|small|0
DFOO|BOY|Bobo Dioulasso|BF|BF-HOU|Bobo Dioulasso Airport|11.160|-4.331|1|large|1
DGAA|ACC|Accra|GH|GH-AA|Kotoka International Airport|5.605|-0.167|3|large|1
DGAH||Ho|GH|GH-TV|Ho Airport|6.580|0.533|9|medium|1
DGLE|TML|Tamale|GH|GH-NP|Yakubu Tali International Airport|9.554|-0.866|1|large|1
DGLN||Navrongo|GH|GH-UE|Navrongo Airport|10.943|-1.087|9|small|0
DGLW|WZA|Wa|GH|GH-UW|Wa Airport|10.083|-2.508|9|small|0
DGLY||Yendi|GH|GH-NP|Yendi Airport|9.425|-0.005|9|small|0
DGSI|KMS|Kumasi|GH|GH-AH|Prempeh I International Airport|6.715|-1.591|2|large|1
DGSN|NYI|Sunyani|GH|GH-BO|Sunyani Airport|7.362|-2.329|9|medium|1
DGTK|TKD|Sekondi-Takoradi|GH|GH-WP|Takoradi Airport|4.896|-1.775|3|medium|1
DIAP|ABJ|Abidjan|CI|CI-AB|Félix-Houphouët-Boigny International Airport|5.261|-3.926|1|large|1
DIBK|BYK|Bouaké|CI|CI-VB|Bouaké Airport|7.739|-5.074|2|medium|1
DIBU|BDK|Bondoukou|CI|CI-ZZ|Soko Airport|8.017|-2.762|3|small|0
DIDK|DIM|Dimbokro|CI|CI-LC|Dimbokro Airport|6.652|-4.641|4|small|0
DIDL|DJO||CI|CI-SM|Daloa Airport|6.793|-6.473|3|medium|0
DIGA|GGN|Gagnoa|CI|CI-SM|Gagnoa Airport|6.103|-5.987|4|small|0
DIKO|HGO|Korhogo|CI|CI-SV|Korhogo Airport|9.387|-5.557|3|medium|1
DIMN|MJC||CI|CI-MG|Man Airport|7.272|-7.587|3|medium|0
DIOD|KEO|Odienne|CI|CI-DN|Odienne Airport|9.539|-7.561|3|small|0
DISP|SPY||CI|CI-BS|San Pedro Airport|4.747|-6.661|3|medium|1
DISS|ZSS|Sassandra|CI|CI-BS|Sassandra Airport|4.929|-6.133|4|small|0
DITB|TXU|Tabou|CI|CI-BS|Tabou Airport|4.438|-7.363|4|small|0
DIYO|ASK|Yamoussoukro|CI|CI-YM|Yamoussoukro International Airport|6.903|-5.366|4|medium|0
DNAA|ABV|Abuja|NG|NG-FC|Nnamdi Azikiwe International Airport|9.007|7.263|2|large|1
DNAK|AKR|Akure|NG|NG-ON|Akure Airport|7.247|5.301|4|medium|1
DNBE|BNI|Benin|NG|NG-ED|Benin Airport|6.317|5.600|3|medium|1
DNBI||Bida|NG|NG-NI|Bida Airport|9.103|6.015|9|small|0
DNCA|CBQ|Calabar|NG|NG-CR|Margaret Ekpo International Airport|4.976|8.347|3|medium|1
DNEN|ENU|Enegu|NG|NG-EN|Akanu Ibiam International Airport|6.474|7.560|3|large|1
DNGO|GMO|Gombe|NG|NG-GO|Gombe Lawanti International Airport|10.299|10.900|3|medium|1
DNGU||Gusau|NG|NG-ZA|Gusau Airport|12.173|6.696|9|medium|0
DNIB|IBA|Ibadan|NG|NG-OY|Ibadan Airport|7.362|3.978|4|medium|1
DNIL|ILR|Ilorin/Ogbomosho|NG|NG-KW|General Tunde Idiagbon International Airport|8.440|4.494|3|large|1
DNIM|QOW|Owerri|NG|NG-IM|Sam Mbakwe International Cargo Airport|5.427|7.206|4|medium|1
DNJO|JOS|Jos|NG|NG-PL|Yakubu Gowon Airport|9.640|8.869|3|medium|1
DNKA|KAD|Kaduna|NG|NG-KD|Kaduna International Airport|10.696|7.320|3|large|1
DNKN|KAN|Kano|NG|NG-KN|Mallam Aminu Kano International Airport|12.046|8.524|2|large|1
DNKT|DKA|Katsina|NG|NG-KT|Umaru Musa Yar'adua Airport|13.008|7.660|4|medium|1
DNMA|MIU|Maiduguri|NG|NG-BO|Maiduguri International Airport|11.854|13.081|3|large|1
DNMK|MDI|Makurdi|NG|NG-BE|Makurdi Airport|7.704|8.614|3|medium|1
DNMM|LOS|Lagos|NG|NG-LA|Murtala Muhammed International Airport|6.577|3.321|0|large|1
DNMN|MXJ|Minna|NG|NG-NI|Minna Airport|9.652|6.462|4|medium|0
DNOS||Oshogbo|NG|NG-OS|Oshogbo Airport|7.783|4.483|9|small|0
DNPO|PHC|Port Harcourt|NG|NG-RI|Port Harcourt International Airport|5.015|6.950|2|large|1
DNSO|SKO|Sokoto|NG|NG-SO|Sadiq Abubakar III International Airport|12.916|5.208|2|large|1
DNYO|YOL|Yola|NG|NG-AD|Yola Airport|9.258|12.430|4|medium|1
DNZA|ZAR|Zaria|NG|NG-KD|Zaria Airport|11.130|7.686|4|medium|0
DRRG||Gaya|NE|NE-3|Gaya Airport|11.890|3.428|9|small|0
DRRI||Bilma|NE|NE-1|Bilma Airport|18.687|12.919|9|small|0
DRRL||Tillabéri|NE|NE-6|Tillabéri Airport|14.256|1.435|9|small|0
DRRM|MFQ|Maradi|NE|NE-4|Maradi Airport|13.502|7.127|3|medium|0
DRRN|NIM|Niamey|NE|NE-8|Diori Hamani International Airport|13.482|2.184|0|large|1
DRRT|THZ|Tahoua|NE|NE-5|Tahoua Airport|14.876|5.265|3|medium|0
DRZA|AJY|Agadez|NE|NE-1|Mano Dayak International Airport|16.966|8.000|1|medium|0
DRZF||Diffa|NE|NE-2|Diffa Airport|13.373|12.627|3|small|0
DRZG||Goure|NE|NE-7|Goure Airport|13.890|10.177|9|small|0
DRZM||Maine-Soroa|NE|NE-2|Maine-Soroa Airport|13.206|12.032|9|small|0
DRZR|ZND|Zinder|NE|NE-7|Zinder Airport|13.779|8.984|3|medium|1
DTKA|TBJ|Tabarka|TN|TN-32|Tabarka-Aïn Draham International Airport|36.980|8.877|4|medium|1
DTMB|MIR|Monastir|TN|TN-52|Monastir Habib Bourguiba International Airport|35.758|10.755|3|medium|1
DTNH|NBE|Enfidha|TN|TN-51|Enfidha - Hammamet International Airport|36.076|10.439|5|medium|1
DTTA|TUN|Tunis|TN|TN-11|Tunis Carthage International Airport|36.851|10.227|1|large|1
DTTB||Borj Challouf|TN|TN-23|Bizerte Sidi Ahmed Air Base|37.242|9.787|4|medium|0
DTTD||Remada|TN|TN-83|Remada Air Base|32.306|10.382|4|medium|0
DTTF|GAF|Gafsa|TN|TN-71|Gafsa Ksar International Airport|34.422|8.822|5|medium|0
DTTG|GAE|Gabès|TN|TN-81|Gabès Matmata International Airport|33.734|9.919|2|medium|0
DTTJ|DJE|Mellita|TN|TN-82|Djerba Zarzis International Airport|33.875|10.777|5|large|1
DTTR|EBM|El Borma|TN|TN-83|El Borma Airport|31.704|9.255|4|medium|0
DTTX|SFA|Sfax|TN|TN-61|Sfax Thyna International Airport|34.718|10.691|3|medium|1
DTTZ|TOE|Tozeur|TN|TN-72|Tozeur Nefta International Airport|33.940|8.111|3|medium|1
DXAK||Atakpamé|TG|TG-P|Akpaka Airport|7.583|1.117|3|small|0
DXDP||Dapaong|TG|TG-S|Djangou Airport|10.800|0.242|3|small|0
DXMG||Mango|TG|TG-S|Sansanné-Mango Airport|10.373|0.471|5|small|0
DXNG|LRL|Niamtougou|TG|TG-K|Niamtougou International Airport|9.767|1.091|4|large|0
DXSK||Sokodé|TG|TG-C|Sokodé Airport|8.994|1.153|3|small|0
DXXX|LFW|Lomé|TG|TG-M|Lomé–Tokoin International Airport|6.166|1.255|2|large|1
EBAW|ANR|Antwerp|BE|BE-VAN|Antwerp International Airport (Deurne)|51.191|4.463|4|medium|1
EBBE||Beauvechain|BE|BE-WBR|Beauvechain Air Base|50.759|4.768|6|medium|0
EBBL||Kleine Brogel|BE|BE-VLI|Kleine Brogel Air Base|51.168|5.470|6|medium|0
EBBR|BRU|Zaventem|BE|BE-VBR|Brussels Airport|50.901|4.484|2|large|1
EBBT||Brasschaat|BE|BE-VAN|Brasschaat Airfield|51.343|4.503|9|small|0
EBBX||Bertrix|BE|BE-WLX|Jehonville Air Base|49.891|5.227|9|small|0
EBCI|CRL|Charleroi|BE|BE-WHT|Brussels South Charleroi Airport|50.462|4.460|5|large|1
EBCV||Chièvres|BE|BE-WHT|Chièvres Air Base|50.576|3.831|4|medium|0
EBDT||Diest|BE|BE-VBR|Schaffen Airfield|51.004|5.065|5|small|0
EBFN||Koksijde|BE|BE-VWV|Koksijde Air Base|51.090|2.653|6|medium|0
EBFS||Florennes|BE|BE-WNA|Florennes Air Base|50.243|4.646|3|medium|0
EBLB||Bütgenbach|BE|BE-WLG|Elsenborn Air Base|50.485|6.183|4|small|0
EBLG|LGG|Grâce-Hollogne|BE|BE-WLG|Liège Airport|50.639|5.444|4|medium|1
EBMB||Steenokkerzeel|BE|BE-VBR|Melsbroek Air Base|50.913|4.491|9|small|0
EBOS|OST|Oostende|BE|BE-VWV|Ostend-Bruges International Airport|51.200|2.875|4|large|1
EBSP||Spa|BE|BE-WLG|Spa-La Sauvenière Airfield|50.482|5.913|9|small|0
EBST||Sint-Truiden|BE|BE-VLI|Sint-Truiden / Brustem Airfield|50.791|5.200|9|small|0
EBSU||Saint Hubert|BE|BE-WLX|Saint Hubert Air Base|50.034|5.441|9|small|0
EBTN||Tienen|BE|BE-VBR|Goetsenhoven Airfield|50.782|4.958|9|small|0
EBWE||Weelde|BE|BE-VAN|Weelde Air Base|51.395|4.960|9|small|0
EBZW||Genk|BE|BE-VLI|Genk Zwartberg Airfield|51.015|5.526|9|small|0
EDAC|AOC|Nobitz|DE|DE-TH|Leipzig–Altenburg Airport|50.982|12.506|5|medium|0
EDAH|HDF|Zirchow|DE|DE-MV|Heringsdorf Airport|53.879|14.152|3|medium|1
EDBC|CSO|Hecklingen|DE|DE-ST|Cochstedt Airport|51.856|11.420|4|small|0
EDBM||Magdeburg|DE|DE-ST|Magdeburg City Airfield|52.074|11.626|9|small|0
EDDB|BER|Berlin|DE|DE-BR|Berlin Brandenburg Airport|52.362|13.502|0|large|1
EDDC|DRS|Dresden|DE|DE-SN|Dresden Airport|51.134|13.768|3|large|1
EDDE|ERF|Erfurt|DE|DE-TH|Erfurt-Weimar Airport|50.978|10.961|2|large|1
EDDF|FRA|Frankfurt am Main|DE|DE-HE|Frankfurt Main Airport|50.027|8.558|1|large|1
EDDG|FMO|Greven|DE|DE-NW|Münster Osnabrück Airport|52.134|7.688|2|large|1
EDDH|HAM|Hamburg|DE|DE-HH|Hamburg Helmut Schmidt Airport|53.630|9.988|2|large|1
EDDK|CGN|Köln (Cologne)|DE|DE-NW|Cologne Bonn Airport|50.866|7.143|4|large|1
EDDL|DUS|Düsseldorf|DE|DE-NW|Düsseldorf Airport|51.290|6.767|3|large|1
EDDM|MUC|Munich|DE|DE-BY|Munich Airport|48.354|11.786|2|large|1
EDDN|NUE|Nuremberg|DE|DE-BY|Nuremberg Airport|49.499|11.078|3|large|1
EDDP|LEJ|Schkeuditz|DE|DE-SN|Leipzig/Halle Airport|51.421|12.233|3|large|1
EDDR|SCN|Saarbrücken|DE|DE-SL|Saarbrücken Airport|49.215|7.110|4|medium|1
EDDS|STR|Stuttgart|DE|DE-BW|Stuttgart Airport|48.690|9.222|3|large|1
EDDV|HAJ|Hannover|DE|DE-NI|Hannover Airport|52.461|9.685|3|large|1
EDDW|BRE|Bremen|DE|DE-HB|Bremen Airport|53.047|8.789|3|large|1
EDFE||Egelsbach|DE|DE-HE|Frankfurt-Egelsbach Airport|49.960|8.643|6|medium|0
EDFH|HHN|Frankfurt am Main (Lautzenhausen)|DE|DE-RP|Frankfurt-Hahn Airport|49.946|7.262|4|large|1
EDFM|MHG|Mannheim|DE|DE-BW|Mannheim-City Airport|49.473|8.514|4|medium|1
EDGS|SGE|Burbach|DE|DE-NW|Siegerland Airport|50.708|8.083|4|medium|0
EDHI|XFW|Hamburg|DE|DE-HH|Hamburg-Finkenwerder Airport|53.535|9.836|6|medium|0
EDHK|KEL|Kiel|DE|DE-SH|Kiel-Holtenau Airport|54.380|10.145|4|medium|0
EDHL|LBC|Lübeck|DE|DE-SH|Lübeck Blankensee Airport|53.805|10.719|4|medium|1
EDJA|FMM|Memmingen|DE|DE-BY|Memmingen Allgau Airport|47.988|10.238|4|large|1
EDLN|MGL|Mönchengladbach|DE|DE-NW|Mönchengladbach Airport|51.230|6.504|6|medium|0
EDLP|PAD|Büren|DE|DE-NW|Paderborn Lippstadt Airport|51.613|8.617|4|large|1
EDLV|NRN|Weeze|DE|DE-NW|Weeze (Niederrhein) Airport|51.601|6.141|6|large|1
EDLW|DTM|Dortmund|DE|DE-NW|Dortmund Airport|51.518|7.612|4|large|1
EDMA|AGB|Augsburg|DE|DE-BY|Augsburg Airport|48.425|10.932|5|medium|0
EDMO|OBF|Weßling|DE|DE-BY|Oberpfaffenhofen Airport|48.081|11.283|6|medium|0
EDNY|FDH|Friedrichshafen|DE|DE-BW|Bodensee Airport Friedrichshafen|47.671|9.511|3|large|1
EDQD|BYU|Bindlach|DE|DE-BY|Bayreuth Airport|49.985|11.640|9|medium|0
EDQM|HOQ|Hof|DE|DE-BY|Hof-Plauen Airport|50.289|11.853|3|medium|0
EDRZ|ZQW|Zweibrücken|DE|DE-RP|Zweibrücken Airport|49.209|7.401|5|small|0
EDSB|FKB|Rheinmünster|DE|DE-BW|Karlsruhe Baden-Baden Airport|48.779|8.081|5|large|1
EDTD||Donaueschingen|DE|DE-BW|Donaueschingen-Villingen Airfield|47.973|8.522|4|medium|0
EDTL|LHA|Lahr/Schwarzwald|DE|DE-BW|Lahr Airport|48.369|7.828|6|medium|0
EDTY||Schwäbisch Hall|DE|DE-BW|Adolf Würth Airport|49.118|9.784|4|medium|0
EDVE|BWE|Braunschweig|DE|DE-NI|Braunschweig-Wolfsburg Airport|52.319|10.556|4|medium|0
EDVK|KSF|Calden|DE|DE-HE|Kassel Airport|51.418|9.392|3|large|1
EDWE|EME|Emden|DE|DE-NI|Emden Airport|53.391|7.228|4|small|1
EDXW|GWT|Sylt|DE|DE-SH|Westerland Sylt Airport|54.913|8.340|4|medium|1
EEEI||Keila|EE|EE-37|Ämari Air Base|59.260|24.205|5|medium|0
EEKA|KDL|Kärdla|EE|EE-39|Kärdla Airport|58.991|22.831|4|medium|1
EEKE|URE|Kuressaare|EE|EE-74|Kuressaare Airport|58.230|22.510|3|medium|1
EEPU|EPU|Pärnu|EE|EE-67|Pärnu Airport|58.419|24.473|4|medium|1
EETN|TLL|Tallinn|EE|EE-37|Lennart Meri Tallinn Airport|59.413|24.833|3|large|1
EETU|TAY|Tartu|EE|EE-7B|Tartu Airport|58.307|26.686|4|medium|1
EFET|ENF|Enontekio|FI|FI-10|Enontekio Airport|68.363|23.424|2|medium|1
EFHA|KEV|Jämsä|FI|FI-08|Halli Airport|61.856|24.787|5|medium|0
EFHK|HEL|Helsinki (Vantaa)|FI|FI-18|Helsinki Vantaa Airport|60.318|24.963|1|large|1
EFHL||Hailuoto|FI|FI-14|Hailuoto Airfield|64.970|24.704|9|small|0
EFIV|IVL|Ivalo|FI|FI-10|Ivalo Airport|68.607|27.405|3|large|1
EFJO|JOE|Joensuu|FI|FI-13|Joensuu Airport|62.659|29.619|4|medium|1
EFJY|JYV|Jyväskylän Maalaiskunta|FI|FI-08|Jyväskylä Airport|62.400|25.678|3|medium|1
EFKA|KAU|Kauhava|FI|FI-03|Kauhava Airfield|63.127|23.051|5|medium|0
EFKE|KEM|Kemi / Tornio|FI|FI-10|Kemi-Tornio Airport|65.779|24.582|4|medium|1
EFKI|KAJ|Kajaani|FI|FI-05|Kajaani Airport|64.285|27.692|3|medium|1
EFKK|KOK|Kokkola / Kruunupyy|FI|FI-07|Kokkola-Pietarsaari Airport|63.721|23.143|4|medium|1
EFKS|KAO|Kuusamo|FI|FI-14|Kuusamo Airport|65.988|29.239|1|medium|1
EFKT|KTT|Kittilä|FI|FI-10|Kittilä International Airport|67.701|24.847|4|large|1
EFKU|KUO|Kuopio / Siilinjärvi|FI|FI-15|Kuopio Airport|63.007|27.798|1|large|1
EFLP|LPP|Lappeenranta|FI|FI-02|Lappeenranta Airport|61.045|28.145|3|large|1
EFMA|MHQ|Mariehamn|FI|FI-01|Mariehamn Airport|60.122|19.898|4|medium|1
EFMI|MIK|Mikkeli|FI|FI-04|Mikkeli Airport|61.687|27.202|5|medium|0
EFOU|OUL|Oulu / Oulunsalo|FI|FI-14|Oulu Airport|64.930|25.355|3|large|1
EFPE||Helsinki|FI|FI-18|Peijaksen Hospital Heliport|60.331|25.061|9|heliport|0
EFPO|POR|Pori|FI|FI-17|Pori Airport|61.462|21.800|4|medium|1
EFPU||Pudasjärvi|FI|FI-14|Pudasjärvi Airfield|65.402|26.947|9|small|0
EFRO|RVN|Rovaniemi|FI|FI-10|Rovaniemi Airport|66.563|25.830|3|large|1
EFSA|SVL|Savonlinna|FI|FI-04|Savonlinna Airport|61.943|28.945|5|medium|1
EFSI|SJY|Seinäjoki / Ilmajoki|FI|FI-03|Seinäjoki Airport|62.692|22.832|5|medium|0
EFSO|SOT|Sodankyla|FI|FI-10|Sodankyla Airport|67.395|26.619|9|medium|0
EFSU||Suomussalmi|FI|FI-05|Suomussalmi Airfield|64.822|28.710|9|small|0
EFTP|TMP|Tampere / Pirkkala|FI|FI-11|Tampere-Pirkkala Airport|61.414|23.604|4|large|1
EFTU|TKU|Turku|FI|FI-19|Turku Airport|60.514|22.263|3|large|1
EFUT|UTI|Utti / Valkeala|FI|FI-09|Utti Air Base|60.896|26.938|5|medium|0
EFVA|VAA|Vaasa|FI|FI-12|Vaasa Airport|63.050|21.763|2|large|1
EFVI||Viitasaari|FI|FI-08|Viitasaari Airfield|63.123|25.816|9|small|0
EFVR|VRK|Varkaus / Joroinen|FI|FI-04|Varkaus Airport|62.171|27.869|4|medium|0
EGAA|BFS|Belfast|GB|GB-NIR|Belfast International Airport|54.658|-6.216|3|large|1
EGAC|BHD|Belfast|GB|GB-NIR|George Best Belfast City Airport|54.618|-5.872|6|medium|1
EGAE|LDY|Derry, Derry and Strabane|GB|GB-NIR|City of Derry Airport|55.043|-7.161|4|medium|1
EGBB|BHX|Birmingham, West Midlands|GB|GB-ENG|Birmingham Airport|52.454|-1.748|3|large|1
EGBJ|GLO|Staverton, Gloucestershire|GB|GB-ENG|Gloucestershire Airport|51.894|-2.167|5|medium|0
EGCC|MAN|Manchester, Greater Manchester|GB|GB-ENG|Manchester Airport|53.349|-2.280|2|large|1
EGCK||Caernarfon|GB|GB-WLS|Caernarfon Airport|53.102|-4.338|3|small|0
EGDC||Chivenor, Devon|GB|GB-ENG|Royal Marines Base Chivenor|51.087|-4.150|9|medium|0
EGDM||Salisbury, Wiltshire|GB|GB-ENG|MoD Boscombe Down|51.152|-1.747|5|medium|0
EGDP||Portland|GB|GB-ENG|RNAS Portland Heliport|50.568|-2.450|9|heliport|0
EGDR||Helston, Cornwall|GB|GB-ENG|RNAS Culdrose|50.086|-5.256|7|medium|0
EGDY|YEO|Yeovil, Somerset|GB|GB-ENG|RNAS Yeovilton|51.009|-2.639|4|medium|0
EGEC|CAL|Campbeltown|GB|GB-SCT|Campbeltown Airport|55.437|-5.686|5|medium|1
EGEO|OBN|North Connel, Argyll and Bute|GB|GB-SCT|Oban Airport|56.464|-5.400|4|small|1
EGFF|CWL|Cardiff|GB|GB-WLS|Cardiff International Airport|51.397|-3.343|4|large|1
EGFH|SWS|Swansea|GB|GB-WLS|Swansea Airport|51.601|-4.071|9|medium|0
EGGD|BRS|Bristol|GB|GB-ENG|Bristol Airport|51.382|-2.716|3|large|1
EGGP|LPL|Liverpool|GB|GB-ENG|Liverpool John Lennon Airport|53.335|-2.850|5|large|1
EGGW|LTN|Luton, Luton|GB|GB-ENG|London Luton Airport|51.875|-0.368|5|large|1
EGHC|LEQ|Land's End, Cornwall|GB|GB-ENG|Land's End Airport|50.103|-5.671|2|small|1
EGHE|ISC|St. Mary's, Isles of Scilly|GB|GB-ENG|St. Mary's Airport|49.913|-6.292|4|small|1
EGHH|BOH|Bournemouth|GB|GB-ENG|Bournemouth Airport|50.780|-1.840|3|medium|1
EGHI|SOU|Southampton|GB|GB-ENG|Southampton Airport|50.950|-1.357|4|medium|1
EGHK|PZE|Penzance, Cornwall|GB|GB-ENG|Penzance Heliport|50.130|-5.514|6|heliport|1
EGHQ|NQY|Newquay, Cornwall|GB|GB-ENG|Cornwall Airport Newquay|50.441|-4.995|5|medium|1
EGJA|ACI|Saint Anne|GG|GG-A|Alderney Airport|49.706|-2.215|5|medium|1
EGJB|GCI|Saint Peter Port|GG|GG-G|Guernsey Airport|49.435|-2.602|3|medium|1
EGJJ|JER|St. Peter|JE|JE-U-A|Jersey Airport|49.208|-2.196|5|medium|1
EGKA|ESH|Brighton, East Sussex|GB|GB-ENG|Brighton City Airport|50.836|-0.297|5|medium|0
EGKB|BQH|London|GB|GB-ENG|London Biggin Hill Airport|51.331|0.032|5|medium|0
EGKK|LGW|London|GB|GB-ENG|London Gatwick Airport|51.149|-0.186|5|large|1
EGLC|LCY|London|GB|GB-ENG|London City Airport|51.505|0.055|6|medium|1
EGLF|FAB|Farnborough, Hampshire|GB|GB-ENG|Farnborough Airport|51.276|-0.776|6|medium|0
EGLL|LHR|London|GB|GB-ENG|London Heathrow Airport|51.471|-0.460|0|large|1
EGMC|SEN|Southend-on-Sea, Essex|GB|GB-ENG|London Southend Airport|51.571|0.694|4|medium|1
EGMD|LYX|Romney Marsh, Kent|GB|GB-ENG|Lydd London Ashford Airport|50.956|0.939|4|medium|0
EGNC|CAX|Carlisle, Cumbria|GB|GB-ENG|Carlisle Lake District Airport|54.938|-2.809|6|medium|0
EGNH|BLK|Blackpool|GB|GB-ENG|Blackpool Airport|53.772|-3.029|4|medium|0
EGNJ|HUY|Grimsby, Lincolnshire|GB|GB-ENG|Humberside Airport|53.576|-0.350|3|medium|1
EGNL|BWF|Barrow-in-Furness|GB|GB-ENG|Barrow Walney Island Airport|54.129|-3.268|9|medium|0
EGNM|LBA|Leeds, West Yorkshire|GB|GB-ENG|Leeds Bradford Airport|53.866|-1.661|4|large|1
EGNO|WRT|Warton|GB|GB-ENG|Warton Aerodrome|53.745|-2.883|6|medium|0
EGNR|CEG|Broughton|GB|GB-WLS|Hawarden Airport|53.178|-2.978|6|medium|0
EGNS|IOM|Castletown, Rushen|IM|IM-U-A|Isle of Man Airport|54.083|-4.624|3|large|1
EGNT|NCL|Newcastle upon Tyne, Tyne and Wear|GB|GB-ENG|Newcastle International Airport|55.038|-1.690|5|large|1
EGNV|MME|Darlington, Durham|GB|GB-ENG|Teesside International Airport|54.509|-1.429|3|medium|1
EGNX|EMA|Nottingham, Leicestershire|GB|GB-ENG|East Midlands Airport|52.831|-1.328|4|large|1
EGOM||Spadeadam|GB|GB-ENG|RAF Spadeadam|55.050|-2.550|3|medium|0
EGOS||Shrewsbury, Shropshire|GB|GB-ENG|RAF Shawbury|52.798|-2.668|4|medium|0
EGOV|VLY|Angelsey|GB|GB-WLS|Anglesey Airport|53.248|-4.535|6|medium|0
EGOW||Southport, Sefton|GB|GB-ENG|RAF Woodvale|53.582|-3.056|6|small|0
EGPA|KOI|Kirkwall, Orkney Islands|GB|GB-SCT|Kirkwall Airport|58.958|-2.905|4|medium|1
EGPB|LSI|Lerwick, Shetland|GB|GB-SCT|Sumburgh Airport|59.879|-1.296|3|medium|1
EGPC|WIC|Wick|GB|GB-SCT|Wick John O'Groats Airport|58.459|-3.093|3|medium|1
EGPD|ABZ|Aberdeen|GB|GB-SCT|Aberdeen International Airport|57.202|-2.198|3|large|1
EGPE|INV|Inverness, Highland|GB|GB-SCT|Inverness Airport|57.542|-4.048|6|medium|1
EGPF|GLA|Glasgow|GB|GB-SCT|Glasgow Airport|55.872|-4.433|1|large|1
EGPH|EDI|Ingliston, Edinburgh|GB|GB-SCT|Edinburgh Airport|55.950|-3.372|4|large|1
EGPI|ILY|Isle of Islay, Argyll and Bute|GB|GB-SCT|Islay Airport|55.683|-6.258|4|medium|1
EGPK|PIK|Prestwick, South Ayrshire|GB|GB-SCT|Glasgow Prestwick Airport|55.501|-4.577|5|large|1
EGPL|BEB|Balivanich, Eilean Siar|GB|GB-SCT|Benbecula Airport|57.481|-7.363|4|medium|1
EGPN|DND|Dundee|GB|GB-SCT|Dundee Airport|56.452|-3.026|6|medium|1
EGPO|SYY|Stornoway, Western Isles|GB|GB-SCT|Stornoway Airport|58.216|-6.331|2|medium|1
EGPT|PSL|Perth, Perth and Kinross|GB|GB-SCT|Perth/Scone Airport|56.439|-3.372|9|small|0
EGPU|TRE|Balemartine, Argyll and Bute|GB|GB-SCT|Tiree Airport|56.499|-6.869|3|medium|1
EGPW||Baltasound, Shetland Islands|GB|GB-SCT|Unst Airfield|60.747|-0.854|9|small|0
EGQL|ADX|Leuchars, Fife|GB|GB-SCT|Leuchars Station Airfield|56.374|-2.869|3|medium|0
EGQM||Alnwick, Northumberland|GB|GB-ENG|RAF Boulmer|55.420|-1.600|3|heliport|0
EGQS|LMO|Lossiemouth, Moray|GB|GB-SCT|RAF Lossiemouth|57.705|-3.339|6|medium|0
EGSC|CBG|Cambridge, Cambridgeshire|GB|GB-ENG|Cambridge City Airport|52.205|0.175|5|medium|0
EGSD||Great Yarmouth, Norfolk|GB|GB-ENG|Great Yarmouth - North Denes Heliport|52.636|1.723|6|heliport|0
EGSH|NWI|Norwich, Norfolk|GB|GB-ENG|Norwich Airport|52.676|1.283|3|medium|1
EGSS|STN|London, Essex|GB|GB-ENG|London Stansted Airport|51.885|0.235|3|large|1
EGSY||St Athan, Vale of Glamorgan|GB|GB-WLS|MOD St Athan|51.405|-3.433|7|medium|0
EGTC||Cranfield, Central Bedfordshire|GB|GB-ENG|Cranfield Airport|52.072|-0.617|4|medium|0
EGTE|EXT|Exeter, Devon|GB|GB-ENG|Exeter International Airport|50.734|-3.414|4|medium|1
EGTK|OXF|Kidlington, Oxfordshire|GB|GB-ENG|London Oxford Airport|51.837|-1.320|6|medium|0
EGUB|BEX|Wallingford, Oxfordshire|GB|GB-ENG|RAF Benson|51.614|-1.096|5|medium|0
EGUL|LKZ|Brandon, Suffolk|GB|GB-ENG|RAF Lakenheath|52.410|0.561|5|medium|0
EGUN|MHZ|Bury Saint Edmunds, Suffolk|GB|GB-ENG|RAF Mildenhall|52.362|0.486|6|medium|0
EGUW||Ipswich, Suffolk|GB|GB-ENG|Wattisham Airfield|52.127|0.956|4|medium|0
EGUY|QUY|St Ives, Cambridgeshire|GB|GB-ENG|RAF Wyton|52.357|-0.108|5|small|0
EGVA|FFD|Fairford, Gloucestershire|GB|GB-ENG|RAF Fairford|51.684|-1.789|6|medium|0
EGVN|BZZ|Carterton, Oxfordshire|GB|GB-ENG|RAF Brize Norton|51.750|-1.584|5|medium|0
EGVO|ODH|Hook, Hampshire|GB|GB-ENG|RAF Odiham|51.234|-0.943|5|medium|0
EGVP||Middle Wallop, Hampshire|GB|GB-ENG|Middle Wallop Airfield|51.144|-1.569|6|small|0
EGWC||Cosford, Shropshire|GB|GB-ENG|RAF Cosford|52.641|-2.305|5|medium|0
EGWU|NHT|Northolt, Greater London|GB|GB-ENG|RAF Northolt|51.553|-0.418|6|medium|0
EGXC|QCY|Lincoln, Lincolnshire|GB|GB-ENG|RAF Coningsby|53.093|-0.166|5|medium|0
EGXE||Northallerton, North Yorkshire|GB|GB-ENG|RAF Leeming|54.297|-1.539|6|medium|0
EGXH|BEQ|Bury Saint Edmunds, Suffolk|GB|GB-ENG|RAF Honington|52.343|0.773|9|medium|0
EGXT||Peterborough, Cambridgeshire|GB|GB-ENG|RAF Wittering|52.613|-0.476|4|medium|0
EGXW|WTN|Lincoln, Lincolnshire|GB|GB-ENG|RAF Waddington|53.166|-0.524|4|medium|0
EGXZ||Thirsk, North Yorkshire|GB|GB-ENG|RAF Topcliffe|54.204|-1.380|5|medium|0
EGYD||Sleaford, Lincolnshire|GB|GB-ENG|RAF Cranwell|53.027|-0.493|6|medium|0
EGYE||Grantham, Lincolnshire|GB|GB-ENG|RAF Barkston Heath|52.961|-0.559|5|medium|0
EGYM|KNF|King's Lynn, Norfolk|GB|GB-ENG|RAF Marham|52.648|0.551|4|medium|0
EGYP|MPN|Mount Pleasant|FK|FK-U-A|Mount Pleasant Airport / RAF Mount Pleasant|-51.823|-58.446|0|medium|1
EHAK||North Sea|NL|NL-XX|A12-CPP Platform Helipad|55.399|3.810|4|heliport|0
EHAM|AMS|Amsterdam|NL|NL-NH|Amsterdam Airport Schiphol|52.309|4.764|1|large|1
EHBK|MST|Maastricht|NL|NL-LI|Maastricht Aachen Airport|50.911|5.769|4|large|1
EHDL||Arnhem|NL|NL-GE|Deelen Air Base|52.061|5.873|3|medium|0
EHDV|||NL|NL-XX|D15-FA-1 Heliport|54.325|2.934|5|heliport|0
EHEH|EIN|Eindhoven|NL|NL-NB|Eindhoven Airport|51.450|5.375|5|large|1
EHFD|||NL|NL-XX|F3-FB-1|54.853|4.695|3|heliport|0
EHFS||Vlissingen|NL|NL-ZL|KNMI Weather Station|51.441|3.596|5|heliport|0
EHGG|GRQ|Groningen|NL|NL-DR|Groningen Airport Eelde|53.119|6.578|3|large|1
EHGR|GLZ|Rijen|NL|NL-NB|Gilze Rijen Air Base|51.567|4.932|3|medium|0
EHHW||Gemini Wind Farm|NL|NL-FR|Buitengaats / BG-OHVS2 Helipad|54.037|6.042|4|heliport|0
EHJA|||NL|NL-XX|J6-A Heliport|53.823|2.944|3|heliport|0
EHJR|||NL|NL-XX|K13-A Heliport|53.217|3.219|6|heliport|0
EHKD|DHR|Den Helder|NL|NL-NH|De Kooy Airfield / Den Helder Naval Air Station|52.923|4.781|4|medium|0
EHKV|||NL|NL-XX|K14-FA-1C Heliport|53.269|3.626|4|heliport|0
EHLE|LEY|Lelystad|NL|NL-FL|Lelystad Airport|52.453|5.515|4|medium|0
EHLW|LWR|Leeuwarden|NL|NL-FR|Leeuwarden Air Base|53.229|5.761|4|medium|0
EHMA||Buren|NL|NL-FR|AWG-1 Helipad|53.491|5.941|5|heliport|0
EHMG|||NL|NL-XX|L9-FF-1 Heliport|53.614|4.960|4|heliport|0
EHPG|||NL|NL-XX|P11-B (De Ruyter) Heliport|52.360|3.342|4|heliport|0
EHQE|||NL|NL-XX|Hoorn-A Heliport|52.924|4.150|5|heliport|0
EHQN|||NL|NL-XX|Hollandse Kust Noord Heliport|52.654|4.262|6|heliport|0
EHQS|||NL|NL-XX|Hollandse Kust Zuid Alpha Heliport|52.319|4.043|6|heliport|0
EHQW|||NL|NL-XX|Hollandse Kust West Alpha Heliport|52.680|3.805|6|heliport|0
EHRD|RTM|Rotterdam|NL|NL-ZH|Rotterdam The Hague Airport|51.957|4.437|4|large|1
EHSA|||NL|NL-XX|Europlatform Heliport|51.998|3.275|5|heliport|0
EHSC||Goeree-Overflakkee|NL|NL-ZH|Lichteiland Goeree Heliport|51.925|3.670|5|heliport|0
EHSG|||NL|NL-XX|Borssele Alpha Heliport|51.700|3.057|6|heliport|0
EHTW|ENS|Enschede|NL|NL-OV|Twente Airport|52.276|6.889|3|medium|0
EHVK|UDE|Uden|NL|NL-NB|Volkel Air Base|51.657|5.708|4|medium|0
EHVL||Oost-Vlieland|NL|NL-FR|Vliehors Shooting Range and Heliport|53.249|4.944|5|heliport|0
EHWO|WOE|Hoogerheide|NL|NL-NB|Woensdrecht Air Base|51.449|4.342|6|medium|0
EICK|ORK|Cork|IE|IE-CO|Cork International Airport|51.841|-8.491|3|large|1
EIDL|CFN|Donegal|IE|IE-DL|Donegal Airport|55.044|-8.341|3|medium|1
EIDW|DUB|Dublin|IE|IE-D|Dublin Airport|53.429|-6.262|1|large|1
EIKN|NOC|Charlestown|IE|IE-MO|Ireland West Airport Knock|53.910|-8.817|2|large|1
EIKY|KIR|Farranfore|IE|IE-KY|Kerry Airport|52.181|-9.524|4|medium|1
EIME||Baldonnel|IE|IE-D|Casement Air Base|53.302|-6.451|6|medium|0
EINN|SNN|Shannon|IE|IE-CE|Shannon Airport|52.702|-8.925|3|large|1
EISG|SXL|Sligo|IE|IE-SO|Sligo Airport|54.280|-8.599|5|medium|0
EIWF|WAT|Waterford|IE|IE-WD|Waterford Airport|52.187|-7.087|3|medium|0
EKAH|AAR|Aarhus|DK|DK-82|Aarhus Airport|56.303|10.618|3|large|1
EKAT||Anholt|DK|DK-82|Anholt Airfield|56.698|11.556|9|small|1
EKBI|BLL|Billund|DK|DK-83|Billund Airport|55.740|9.157|2|large|1
EKCH|CPH|Copenhagen|DK|DK-84|Copenhagen Kastrup Airport|55.618|12.656|1|large|1
EKEB|EBJ|Esbjerg|DK|DK-83|Esbjerg Airport|55.526|8.553|5|medium|1
EKGC|||DK|DK-XX|Gorm C Helideck|55.580|4.759|7|heliport|0
EKHA|||DK|DK-XX|Halfdan A Helideck|55.531|5.004|5|heliport|0
EKHD|||DK|DK-XX|Harald Helideck|56.344|4.272|2|heliport|0
EKHN|||DK|DK-XX|Horns Rev B Helideck|55.600|7.624|4|heliport|0
EKHO||Struer|DK|DK-82|Lindtorp Airfield|56.397|8.444|4|small|0
EKHR|||DK|DK-XX|Horns Rev A Helideck|55.509|7.875|6|heliport|0
EKKA|KRP|Karup|DK|DK-82|Midtjyllands Airport / Air Base Karup|56.297|9.104|5|medium|1
EKMB|MRW|Rødby|DK|DK-85|Lolland Falster Maribo Airport|54.699|11.438|9|medium|0
EKOD|ODE|Odense|DK|DK-83|Odense Hans Christian Andersen Airport|55.475|10.327|5|large|1
EKRK|RKE|Roskilde|DK|DK-85|Copenhagen Roskilde Airport|55.586|12.131|5|medium|1
EKRN|RNN|Rønne|DK|DK-84|Bornholm Airport|55.063|14.760|3|medium|1
EKRS||Ringsted|DK|DK-85|Ringsted Airfield|55.426|11.807|4|small|0
EKSB|SGD|Sønderborg|DK|DK-83|Sønderborg Airport|54.964|9.792|3|medium|1
EKSN|CNL|Sindal|DK|DK-81|Sindal Airport|57.504|10.229|5|medium|0
EKSP|SKS|Vojens|DK|DK-83|Skrydstrup Air Base|55.221|9.267|5|medium|0
EKST||Svendborg|DK|DK-83|Sydfyn (Tasinge) Airfield|55.017|10.563|4|small|1
EKSV|SQW|Skive|DK|DK-82|Skive Airport|56.550|9.173|9|medium|0
EKTE|||DK|DK-XX|Tyra E Helideck|55.722|4.802|6|heliport|0
EKTS|TED|Thisted|DK|DK-81|Thisted Airport|57.069|8.705|3|medium|0
EKVA||Varde|DK|DK-83|Varde Airfield|55.608|8.440|6|small|0
EKVD||Kolding / Vamdrup|DK|DK-83|Kolding Vamdrup Airfield|55.436|9.331|5|medium|0
EKVG|FAE|Vágar|FO|FO-U-A|Vágar Airport|62.063|-7.276|0|large|1
EKVJ|STA|Skjern|DK|DK-82|Stauning Vestjylland  Airport|55.990|8.354|5|medium|0
EKYT|AAL|Aalborg|DK|DK-81|Aalborg Airport|57.095|9.850|3|large|1
ELLX|LUX|Luxembourg|LU|LU-L|Luxembourg-Findel International Airport|49.627|6.212|3|large|1
ENAL|AES|Ålesund|NO|NO-15|Ålesund Airport|62.560|6.111|4|large|1
ENAN|ANX|Andenes|NO|NO-18|Andøya Airport, Andenes|69.295|16.139|4|medium|1
ENAS||Ny-Ålesund|NO|NO-21|Ny-Ålesund Airport, Hamnerabben|78.927|11.874|4|small|0
ENAT|ALF|Alta|NO|NO-56|Alta Airport|69.976|23.372|4|medium|1
ENBJ||Herwighamna|NO|NO-21|Bjørnøya Heliport|74.504|19.000|9|heliport|0
ENBL|FDE|Førde|NO|NO-46|Førde Airport, Bringeland|61.391|5.757|5|small|1
ENBM||Tjukkebygdi|NO|NO-46|Bømoen Airfield|60.638|6.500|9|small|0
ENBN|BNN|Brønnøy|NO|NO-18|Brønnøysund Airport, Brønnøy|65.461|12.217|4|medium|1
ENBO|BOO|Bodø|NO|NO-18|Bodø Airport|67.269|14.365|1|large|1
ENBR|BGO|Bergen|NO|NO-46|Bergen Airport, Flesland|60.293|5.218|2|large|1
ENBS|BJF|Båtsfjord|NO|NO-56|Båtsfjord Airport|70.600|29.693|4|medium|1
ENBV|BVG|Berlevåg|NO|NO-56|Berlevåg Airport|70.872|29.034|5|medium|1
ENCN|KRS|Kristiansand(Kjevik)|NO|NO-42|Kristiansand Airport|58.204|8.085|4|large|1
ENDR||Norwegian Sea|NO|NO-XX|Draugen Platform Helipad|64.356|7.792|3|heliport|0
ENDU|BDU|Målselv|NO|NO-55|Bardufoss Airport|69.056|18.540|4|medium|1
ENEV|EVE|Evenes|NO|NO-18|Harstad/Narvik Airport|68.491|16.678|3|large|1
ENFB|||NO|NO-XX|Statfjord B|61.206|1.829|6|heliport|0
ENFG|VDB|Fagernes|NO|NO-34|Fagernes Airport, Leirin|61.016|9.288|3|small|0
ENFL|FRO|Florø|NO|NO-46|Florø Airport|61.584|5.025|4|medium|1
ENGC|||NO|NO-XX|Gullfaks C Helipad|61.214|2.271|3|heliport|0
ENGK|||NO|NO-42|Arendal Airfield, Gullknapp|58.517|8.700|3|small|0
ENGM|OSL|Oslo (Gardermoen)|NO|NO-32|Oslo Airport|60.194|11.100|1|large|1
ENHD|HAU|Karmøy|NO|NO-11|Haugesund Airport, Karmøy|59.345|5.208|4|medium|1
ENHE||Norwegian Sea|NO|NO-XX|Heidrun A Helipad|65.326|7.316|1|heliport|0
ENHF|HFT|Hammerfest|NO|NO-56|Hammerfest Airport|70.680|23.669|4|medium|1
ENHK|HAA|Hasvik|NO|NO-56|Hasvik Airport|70.487|22.140|5|small|1
ENHM|||NO|NO-XX|Heimdal Helipad|59.567|2.233|3|heliport|0
ENHO|||NO|NO-21|Hopen Heliport|76.508|25.014|9|heliport|0
ENHV|HVG|Honningsvåg|NO|NO-56|Honningsvåg Airport, Valan|71.010|25.984|4|medium|1
ENJA|||NO|NO-22|Jan Mayensfield|70.944|-8.652|9|small|0
ENJS||North Sea|NO|NO-XX|Johan Sverdrup Helipad|58.835|2.546|4|heliport|0
ENKA||Kautokeino|NO|NO-56|Kautokeino Airfield|69.040|23.034|9|small|0
ENKB|KSU|Kvernberget|NO|NO-15|Kristiansund Airport, Kvernberget|63.112|7.825|3|medium|1
ENKR|KKN|Kirkenes|NO|NO-56|Kirkenes Airport, Høybuktmoen|69.726|29.891|2|medium|1
ENLA|||NO|NO-XX|Ula Platform|57.112|2.847|4|heliport|0
ENLE||North Sea.|NO|NO-XX|Ekofisk Oil Pltf Helipad|56.533|3.217|3|heliport|0
ENLI||Farsund|NO|NO-42|Lista Airport|58.099|6.626|9|small|0
ENLK|LKN|Leknes|NO|NO-18|Leknes Airport|68.152|13.609|4|medium|1
ENMH|MEH|Mehamn|NO|NO-56|Mehamn Airport|71.030|27.827|3|medium|1
ENML|MOL|Årø|NO|NO-15|Molde Airport, Årø|62.745|7.263|5|medium|1
ENMS|MJF|Mosjøen|NO|NO-18|Mosjøen Airport, Kjærstad|65.784|13.215|5|medium|1
ENNA|LKL|Lakselv|NO|NO-56|Lakselv Airport, Banak|70.069|24.973|3|medium|1
ENNE||Norwegian Sea|NO|NO-XX|Norne A Helipad|66.033|8.083|2|heliport|0
ENNM|OSY|Namsos|NO|NO-50|Namsos Airport|64.472|11.579|4|small|1
ENNO|NTB|Notodden|NO|NO-40|Notodden Airport|59.565|9.213|4|medium|0
ENOA|||NO|NO-XX|Oseberg A Platform|60.491|2.826|4|heliport|0
ENOL|OLA|Ørland|NO|NO-50|Ørland Airport|63.699|9.604|4|medium|1
ENOV|HOV|Ørsta|NO|NO-15|Ørsta-Volda Airport, Hovden|62.180|6.074|5|medium|1
ENQA|||NO|NO-XX|Troll A Platform|60.645|3.725|5|heliport|0
ENQC|||NO|NO-XX|Troll C FPU|60.886|3.610|6|heliport|0
ENQR||Norwegian Sea|NO|NO-XX|Snorre B Helipad|61.517|2.217|6|heliport|0
ENRA|MQN|Mo i Rana|NO|NO-18|Mo i Rana Airport, Røssvoll|66.364|14.301|4|medium|1
ENRM|RVK|Rørvik|NO|NO-50|Rørvik Airport, Ryum|64.838|11.146|3|medium|1
ENRO|RRS|Røros|NO|NO-50|Røros Airport|62.578|11.342|4|medium|1
ENRS|RET|Røst|NO|NO-18|Røst Airport|67.526|12.102|4|small|1
ENRY|RYG|Oslo|NO|NO-31|Moss Airport, Rygge|59.379|10.785|5|medium|0
ENSB|LYR|Longyearbyen|NO|NO-21|Svalbard Airport, Longyear|78.246|15.466|0|medium|1
ENSD|SDN|Sandane|NO|NO-46|Sandane Airport, Anda|61.830|6.106|3|small|1
ENSE||Norwegian Sea|NO|NO-XX|Snorre A Helipad|61.449|2.143|5|heliport|0
ENSF|||NO|NO-XX|Statfjord A Helipad|61.255|1.852|6|heliport|0
ENSG|SOG|Sogndal|NO|NO-46|Sogndal Airport, Haukåsen|61.156|7.138|4|small|1
ENSH|SVJ|Svolvær|NO|NO-18|Svolvær Airport, Helle|68.243|14.669|5|medium|1
ENSK|SKN|Hadsel|NO|NO-18|Stokmarknes Airport, Skagen|68.579|15.033|4|medium|1
ENSL|||NO|NO-XX|Sleipner A Platform|58.367|1.907|3|heliport|0
ENSN|SKE|Geiteryggen|NO|NO-40|Skien Airport|59.185|9.567|3|medium|0
ENSO|SRP|Leirvik|NO|NO-46|Stord Airport, Sørstokken|59.792|5.341|4|medium|1
ENSR|SOJ|Sørkjosen|NO|NO-55|Sørkjosen Airport|69.787|20.959|4|medium|1
ENSS|VAW|Vardø|NO|NO-56|Vardø Airport, Svartnes|70.355|31.045|4|medium|1
ENST|SSJ|Alstahaug|NO|NO-18|Sandnessjøen Airport, Stokka|65.957|12.469|3|medium|1
ENTC|TOS|Tromsø|NO|NO-55|Tromsø Airport|69.683|18.919|0|large|1
ENTO|TRF|Sandefjord(Torp)|NO|NO-39|Sandefjord Airport, Torp|59.187|10.259|5|large|1
ENUG|||NO|NO-XX|Goliat|71.300|22.250|3|heliport|0
ENVA|TRD|Trondheim|NO|NO-50|Trondheim Airport, Værnes|63.458|10.924|0|large|1
ENVD|VDS|Vadsø|NO|NO-56|Vadsø Airport|70.065|29.845|5|medium|1
ENVR|VRY|Værøy|NO|NO-18|Værøy Heliport|67.655|12.727|6|heliport|1
ENWV||North Sea|NO|NO-XX|Valhall PH Helipad|56.283|3.400|5|heliport|0
ENZV|SVG|Stavanger|NO|NO-11|Stavanger Airport, Sola|58.877|5.638|3|large|1
EPBY|BZG|Bydgoszcz|PL|PL-KP|Ignacy Jan Paderewski Bydgoszcz Airport|53.097|17.978|3|medium|1
EPGD|GDN|Gdańsk|PL|PL-PM|Gdańsk Lech Wałęsa Airport|54.378|18.466|2|large|1
EPGI||Grudziądz|PL|PL-KP|Grudziądz Lisie Kąty Airfield|53.524|18.849|4|small|0
EPKK|KRK|Balice|PL|PL-MA|Kraków John Paul II International Airport|50.078|19.785|2|large|1
EPKT|KTW|Katowice|PL|PL-SL|Katowice Wojciech Korfanty International Airport|50.476|19.081|4|large|1
EPLB|LUZ|Lublin|PL|PL-LU|Lublin Airport|51.240|22.713|3|large|1
EPLL|LCJ|Łódź|PL|PL-LD|Łódź Władysław Reymont Airport|51.722|19.398|3|large|1
EPMO|WMI|Nowy Dwór Mazowiecki|PL|PL-MZ|Warsaw Modlin Airport|52.451|20.652|5|large|1
EPPO|POZ|Poznań|PL|PL-WP|Poznań-Ławica Airport|52.422|16.823|2|large|1
EPRA|RDO|Radom|PL|PL-MZ|Warsaw Radom Airport|51.389|21.215|4|medium|1
EPRZ|RZE|Jasionka|PL|PL-PK|Rzeszów-Jasionka Airport|50.110|22.024|3|large|1
EPSC|SZZ|Szczecin(Glewice)|PL|PL-ZP|Solidarity Szczecin–Goleniów Airport|53.585|14.902|3|large|1
EPSY|SZY|Szymany|PL|PL-WN|Olsztyn-Mazury Airport|53.482|20.938|3|medium|1
EPWA|WAW|Warsaw|PL|PL-MZ|Warsaw Chopin Airport|52.166|20.967|1|large|1
EPWR|WRO|Wrocław|PL|PL-DS|Copernicus Wrocław Airport|51.104|16.882|3|large|1
EPZG|IEG|Nowe Kramsko|PL|PL-LB|Zielona Góra-Babimost Airport|52.139|15.799|4|medium|1
ESCF||Linköping|SE|SE-E|Malmen Air Base|58.398|15.522|6|medium|0
ESCM||Uppsala|SE|SE-C|Ärna Air Base|59.897|17.589|5|small|0
ESDF|RNB|Ronneby|SE|SE-K|Ronneby Airport|56.267|15.265|3|medium|1
ESGG|GOT|Göteborg|SE|SE-Q|Göteborg Landvetter Airport|57.663|12.280|2|large|1
ESGJ|JKG|Jönköping|SE|SE-F|Jönköping Airport|57.758|14.069|3|medium|1
ESGL|LDK|Lidköping|SE|SE-Q|Lidköping-Hovby Airport|58.465|13.174|5|small|0
ESGP|GSE|Göteborg|SE|SE-Q|Säve Airport|57.775|11.870|6|medium|0
ESGR|KVB|Skövde|SE|SE-Q|Skövde Airport|58.456|13.973|5|medium|0
ESGT|THN|Trollhättan|SE|SE-Q|Trollhättan-Vänersborg Airport|58.318|12.345|5|medium|1
ESIA||Karlsborg|SE|SE-Q|Karlsborg Air Base|58.514|14.507|3|small|0
ESIB||Såtenäs|SE|SE-Q|Såtenäs Air Base|58.426|12.714|4|medium|0
ESKM|MXX|Mora|SE|SE-W|Mora Airport|60.958|14.511|4|medium|1
ESKN|NYO|Nyköping|SE|SE-D|Stockholm Skavsta Airport|58.790|16.911|3|large|1
ESKS|SCR|Malung-Sälen|SE|SE-W|Scandinavian Mountains Airport|61.165|12.834|3|large|1
ESMK|KID|Kristianstad|SE|SE-M|Kristianstad Airport|55.922|14.085|4|medium|0
ESMQ|KLR|Kalmar|SE|SE-H|Kalmar Airport|56.686|16.288|4|medium|1
ESMS|MMX|Malmö|SE|SE-M|Malmö Sturup Airport|55.536|13.376|5|large|1
ESMT|HAD|Halmstad|SE|SE-N|Halmstad Airport|56.691|12.820|3|medium|1
ESMV|||SE|SE-F|Hagshult Air Base|57.292|14.137|5|small|0
ESMX|VXO|Växjö|SE|SE-G|Växjö Kronoberg Airport|56.929|14.728|4|medium|1
ESND|EVG|Sveg|SE|SE-Z|Sveg Airport|62.048|14.423|2|small|1
ESNG|GEV|Gällivare|SE|SE-BD|Gällivare Airport|67.132|20.815|4|medium|1
ESNJ|||SE|SE-BD|Jokkmokk Airfield|66.496|20.147|9|small|0
ESNK|KRF|Nyland|SE|SE-Y|Kramfors-Sollefteå Höga Kusten Airport|63.049|17.769|5|medium|1
ESNL|LYC|Lycksele|SE|SE-AC|Lycksele Airport|64.548|18.716|3|medium|1
ESNN|SDL|Sundsvall/ Härnösand|SE|SE-Y|Sundsvall-Härnösand Airport|62.528|17.444|2|medium|1
ESNO|OER|Örnsköldsvik|SE|SE-Y|Örnsköldsvik Airport|63.408|18.990|4|medium|1
ESNQ|KRN|Kiruna|SE|SE-BD|Kiruna Airport|67.822|20.337|3|large|1
ESNS|SFT|Skellefteå|SE|SE-AC|Skellefteå Airport|64.625|21.077|4|medium|1
ESNU|UME|Umeå|SE|SE-AC|Umeå Airport|63.792|20.283|3|large|1
ESNV|VHM|Vilhelmina|SE|SE-AC|Vilhelmina South Lapland Airport|64.579|16.834|4|medium|1
ESNX|AJR|Arvidsjaur|SE|SE-BD|Arvidsjaur Airport|65.590|19.282|3|medium|1
ESNY|SOO|Söderhamn|SE|SE-X|Söderhamn Airport|61.262|17.099|9|medium|0
ESNZ|OSD|Östersund|SE|SE-Z|Åre Östersund Airport|63.194|14.504|3|medium|1
ESOE|ORB|Örebro|SE|SE-T|Örebro Airport|59.224|15.038|4|medium|1
ESOH|HFS|Råda|SE|SE-S|Hagfors Airport|60.020|13.579|5|small|1
ESOK|KSD|Karlstad|SE|SE-S|Karlstad Airport|59.445|13.337|3|medium|1
ESOW|VST|Stockholm / Västerås|SE|SE-U|Stockholm Västerås Airport|59.589|16.634|4|large|1
ESPA|LLA|Luleå|SE|SE-BD|Luleå Airport|65.544|22.122|1|large|1
ESPE||Vidsel|SE|SE-BD|Vidsel Air Base|65.875|20.150|5|small|0
ESSA|ARN|Stockholm|SE|SE-AB|Stockholm-Arlanda Airport|59.648|17.929|0|large|1
ESSB|BMA|Stockholm|SE|SE-AB|Stockholm-Bromma Airport|59.354|17.942|4|medium|1
ESSD|BLE|Borlange|SE|SE-W|Dala Airport|60.422|15.515|3|medium|1
ESSF|HLF|Hultsfred|SE|SE-H|Hultsfred Airport|57.526|15.823|9|small|0
ESSL|LPI|Linköping|SE|SE-E|Linköping City Airport|58.405|15.684|4|large|1
ESSP|NRK|Norrköping|SE|SE-E|Norrköping Airport|58.586|16.251|5|medium|1
ESST|TYF|Torsby|SE|SE-S|Torsby Airport|60.158|12.991|4|medium|1
ESSV|VBY|Visby|SE|SE-I|Visby Airport|57.663|18.346|2|large|1
ESTA|AGH|Ängelholm|SE|SE-M|Ängelholm-Helsingborg Airport|56.296|12.847|6|medium|1
ESTL||Ljungbyhed|SE|SE-M|Ljungbyhed Airfield|56.083|13.213|5|medium|0
ESUD|SQO|Storuman|SE|SE-AC|Storuman Airport|64.961|17.697|4|medium|0
ESUP|PJA|Pajala|SE|SE-BD|Pajala Airport|67.245|23.075|4|small|1
ESUT|HMV|Hemavan|SE|SE-AC|Hemavan Airport|65.806|15.083|3|small|1
ETAD|SPM|Trier|DE|DE-RP|Spangdahlem Air Base|49.977|6.698|5|medium|0
ETAR|RMS|Ramstein-Miesenbach|DE|DE-RP|Ramstein Air Base|49.437|7.600|5|medium|0
ETEB||Ansbach|DE|DE-BY|Ansbach Katterbach Army Heliport|49.308|10.639|6|heliport|0
ETHA||Altenstadt|DE|DE-BY|Altenstadt Army Airfield|47.835|10.871|5|small|0
ETHB||Bückeburg|DE|DE-NI|Bückeburg Air Base|52.279|9.082|5|medium|0
ETHC||Celle|DE|DE-NI|Celle Army Airfield|52.591|10.022|6|medium|0
ETHE|||DE|DE-NW|Rheine-Bentlage Airfield|52.291|7.387|6|small|0
ETHF|FRZ|Fritzlar|DE|DE-HE|Fritzlar Army Airfield|51.115|9.286|5|medium|0
ETHL||Laupheim|DE|DE-BW|Laupheim Air Base|48.220|9.910|4|medium|0
ETHN||Niederstetten|DE|DE-BW|Niederstetten Army Air Base|49.392|9.957|5|medium|0
ETHS||Faßberg|DE|DE-NI|Faßberg Air Base|52.919|10.186|4|medium|0
ETIC||Grafenwöhr|DE|DE-BY|Grafenwöhr Army Air Field|49.699|11.940|5|medium|0
ETIH||Hohenfels|DE|DE-BY|Hohenfels Army Airfield|49.217|11.836|4|medium|0
ETIK|ILH|Illesheim|DE|DE-BY|Illesheim Army Heliport|49.474|10.388|5|heliport|0
ETMN|FCN|Wurster Nordseeküste|DE|DE-NI|Sea-Airport Cuxhaven/Nordholz / Nordholz Naval Airbase|53.768|8.659|4|medium|1
ETND||Diepholz|DE|DE-NI|Diepholz Air Base|52.586|8.342|5|medium|0
ETNG|GKE|Geilenkirchen|DE|DE-NW|Geilenkirchen Air Base|50.961|6.042|5|medium|0
ETNH||Hohn|DE|DE-SH|Hohn Air Base|54.312|9.538|4|medium|0
ETNL|RLG|Laage|DE|DE-MV|Rostock-Laage Airport|53.918|12.278|4|medium|1
ETNN||Nörvenich|DE|DE-NW|Nörvenich Air Base|50.831|6.658|5|medium|0
ETNS|WBG|Jagel|DE|DE-SH|Schleswig Air Base|54.459|9.516|6|medium|0
ETNT||Wittmund|DE|DE-NI|Wittmundhafen Air Base|53.548|7.667|4|medium|0
ETNW|||DE|DE-NI|Wunstorf Air Base|52.457|9.427|6|medium|0
ETOU|WIE|Wiesbaden|DE|DE-HE|Wiesbaden Army Airfield|50.050|8.325|6|medium|0
ETSB||Alflen|DE|DE-RP|Büchel Air Base|50.174|7.063|5|medium|0
ETSH||Holzdorf|DE|DE-BR|Holzdorf Air Base|51.768|13.168|4|medium|0
ETSI|IGS|Manching|DE|DE-BY|Ingolstadt Manching Airport|48.716|11.534|5|medium|0
ETSL||Graben|DE|DE-BY|Lechfeld Air Base|48.186|10.861|5|medium|0
ETSN||Neuburg an der Donau|DE|DE-BY|Neuburg Air Base|48.711|11.211|6|medium|0
ETWM|||DE|DE-NI|Meppen Air Base|52.723|7.326|4|small|0
EVGA||Lielvarde|LV|LV-067|Lielvarde Air Base|56.778|24.854|5|small|0
EVLA|LPX|Liepāja|LV|LV-112|Liepāja International Airport|56.518|21.097|3|large|0
EVRA|RIX|Riga|LV|LV-062|Riga International Airport|56.921|23.971|1|large|1
EVVA|VNT|Ventspils|LV|LV-VEN|Ventspils International Airport|57.358|21.544|4|small|0
EYKA|KUN|Kaunas|LT|LT-KU|Kaunas International Airport|54.964|24.086|5|large|1
EYPA|PLQ|Palanga|LT|LT-KL|Palanga International Airport|55.973|21.094|5|large|1
EYSA|SQQ|Šiauliai|LT|LT-SA|Šiauliai International Airport|55.894|23.395|4|medium|0
EYVI|VNO|Vilnius|LT|LT-VL|Vilnius International Airport|54.634|25.286|2|large|1
FAAB|ALJ|Alexander Bay|ZA|ZA-NC|Alexander Bay Airport|-28.575|16.533|9|medium|0
FAAN||Aliwal North|ZA|ZA-EC|Aliwal North Airport|-30.681|26.730|9|small|0
FABE|BIY|Bisho|ZA|ZA-EC|Bisho Airport|-32.897|27.279|9|medium|0
FABL|BFN|Bloemfontein|ZA|ZA-FS|Bram Fischer International Airport|-29.093|26.302|2|large|1
FABM||Bethlehem|ZA|ZA-FS|Bethlehem Airport|-28.248|28.336|3|small|0
FACL||Carolina|ZA|ZA-MP|Carolina Airport|-26.078|30.093|9|small|0
FACT|CPT|Cape Town|ZA|ZA-WC|Cape Town International Airport|-33.974|18.604|0|large|1
FACV||Calvinia|ZA|ZA-NC|Calvinia Airport|-31.500|19.726|3|small|0
FADY||De Aar|ZA|ZA-NC|De Aar Military Airport|-30.637|23.920|3|small|0
FAEL|ELS|East London|ZA|ZA-EC|King Phalo Airport|-33.036|27.826|3|large|1
FAEO||Ermelo|ZA|ZA-MP|Ermelo Airport|-26.496|29.980|4|medium|0
FAER|ELL|Ellisras|ZA|ZA-LP|Ellisras Matimba Airport|-23.727|27.688|9|small|0
FAFF||Frankfort|ZA|ZA-FS|Frankfort Airport|-27.287|28.515|9|small|0
FAFR||Fraseburg|ZA|ZA-NC|Fraserburg Airport|-31.934|21.503|9|small|0
FAGC|GCJ|Midrand|ZA|ZA-GT|Grand Central Airport|-25.986|28.140|6|medium|0
FAGE||Gough Island|SH|SH-TA|Gough Island Heliport|-40.348|-9.881|9|heliport|0
FAGG|GRJ|George|ZA|ZA-WC|George Airport|-34.006|22.379|2|large|1
FAGM|QRA|Johannesburg|ZA|ZA-GT|Rand Airport|-26.242|28.151|7|medium|0
FAGR||Graaff-Reinet|ZA|ZA-EC|Graaff Reinet Airport|-32.194|24.541|9|small|0
FAGY||Greytown|ZA|ZA-NL|Greytown Airport|-29.122|30.587|9|small|0
FAHS|HDS|Hoedspruit|ZA|ZA-LP|Eastgate Airport / Air Force Base Hoedspruit|-24.362|31.053|3|medium|1
FAKM|KIM|Kimberley|ZA|ZA-NC|Kimberley Airport|-28.805|24.765|3|large|1
FAKN|MQP|Mbombela|ZA|ZA-MP|Kruger Mpumalanga International Airport|-25.383|31.105|3|large|1
FALA|HLA|Johannesburg|ZA|ZA-GT|Lanseria International Airport|-25.939|27.927|5|large|1
FALE|DUR|Durban|ZA|ZA-NL|King Shaka International Airport|-29.613|31.118|1|large|1
FALM||Louis Trichardt Southwest|ZA|ZA-LP|Makhado Air Force Base Airport|-23.160|29.697|4|small|0
FALW|SDB|Langebaanweg|ZA|ZA-WC|Langebaanweg Air Force Base|-32.969|18.160|3|medium|0
FALY|LAY|Ladysmith|ZA|ZA-NL|Ladysmith Airport|-28.582|29.750|9|medium|0
FAMB||Middelburg|ZA|ZA-MP|Middelburg Airport|-25.685|29.440|9|small|0
FAME||Cape Town (Marion Island)|ZA|ZA-WC|Marion Research Station Heliport|-46.876|37.857|9|heliport|0
FAMG|MGH|Margate|ZA|ZA-NL|Margate Airport|-30.857|30.343|9|medium|1
FAMM|MBD|Mafeking|ZA|ZA-NW|George Dick Montshioa Airport|-25.798|25.548|2|medium|1
FAMO|MZY|Mossel Bay|ZA|ZA-WC|Mossel Bay Airport|-34.159|22.056|9|small|0
FANC|NCS|Newcastle|ZA|ZA-NL|Newcastle Airport|-27.771|29.977|9|medium|0
FANS|NLP|Nelspruit|ZA|ZA-MP|Nelspruit Airport|-25.500|30.914|9|small|0
FAOB|OVG|Overberg|ZA|ZA-WC|Overberg Airport|-34.563|20.252|3|small|0
FAOH|OUH|Oudtshoorn|ZA|ZA-WC|Oudtshoorn Airport|-33.607|22.189|9|medium|0
FAOR|JNB|Johannesburg|ZA|ZA-GT|O.R. Tambo International Airport|-26.140|28.247|0|large|1
FAPE|PLZ|Gqeberha (Port Elizabeth)|ZA|ZA-EC|Chief Dawid Stuurman International Airport|-33.990|25.617|1|large|1
FAPG|PBZ|Plettenberg Bay|ZA|ZA-WC|Plettenberg Bay Airport|-34.088|23.329|9|medium|0
FAPH|PHW|Phalaborwa|ZA|ZA-LP|Hendrik Van Eck Airport|-23.937|31.155|9|medium|1
FAPI||Polokwane|ZA|ZA-LP|Pietersburg Municipal Airport|-23.926|29.484|9|medium|1
FAPJ|JOH|Port St Johns|ZA|ZA-EC|Port St Johns Airport|-31.606|29.522|9|medium|0
FAPM|PZB|Pietermaritzburg|ZA|ZA-NL|Pietermaritzburg Airport|-29.649|30.399|9|medium|1
FAPN|NTY|Pilanesberg|ZA|ZA-NW|Pilanesberg International Airport|-25.334|27.173|3|medium|0
FAPP|PTG|Polokwane|ZA|ZA-LP|Polokwane International Airport|-23.845|29.459|3|large|1
FAPS|PCF|Potchefstroom|ZA|ZA-NW|Potchefstroom Airport|-26.671|27.082|9|medium|0
FAQT|UTW|Queenstown|ZA|ZA-EC|Queenstown Airport|-31.920|26.882|9|medium|0
FARB|RCB|Richards Bay|ZA|ZA-NL|Richards Bay Airport|-28.741|32.092|9|medium|1
FASB|SBU|Springbok|ZA|ZA-NC|Springbok Airport|-29.689|17.940|4|medium|0
FASI||Del Fouche|ZA|ZA-GT|Springs Airfield|-26.249|28.398|6|small|0
FASK||Pretoria|ZA|ZA-GT|Swartkop Air Force Base|-25.810|28.165|9|medium|0
FASS|SIS|Sishen|ZA|ZA-NC|Sishen Airport|-27.649|22.999|9|medium|1
FATH|THY|Thohoyandou|ZA|ZA-LP|Thohoyandou Airport|-23.077|30.384|4|small|0
FATZ|LTA|Tzaneen|ZA|ZA-LP|Tzaneen Airport|-23.822|30.327|9|medium|0
FAUL|ULD|Ulundi|ZA|ZA-NL|Prince Mangosuthu Buthelezi Airport|-28.321|31.417|9|medium|0
FAUP|UTN|Upington|ZA|ZA-NC|Upington Airport|-28.400|21.264|1|medium|1
FAUT|UTT|Mthatha|ZA|ZA-EC|K. D. Matanzima Airport|-31.546|28.673|3|medium|1
FAVB|VRU|Vryburg|ZA|ZA-NW|Vryburg Airport|-26.982|24.729|9|medium|0
FAVG|VIR|Durban|ZA|ZA-NL|Virginia Airport|-29.771|31.058|9|medium|0
FAVR|VRE|Vredendal|ZA|ZA-WC|Vredendal Airport|-31.641|18.545|9|medium|0
FAVV||Vereeniging|ZA|ZA-GT|Vereeniging Airport|-26.566|27.961|4|medium|0
FAVY|VYD|Vryheid|ZA|ZA-NL|Vryheid Airport|-27.787|30.796|9|small|0
FAWB|PRY|Pretoria|ZA|ZA-GT|Wonderboom Airport|-25.654|28.224|5|medium|0
FAWI||Witbank|ZA|ZA-MP|Witbank Airport|-25.832|29.192|9|small|0
FAWK|WKF|Pretoria|ZA|ZA-GT|Waterkloof Air Force Base|-25.830|28.222|6|medium|0
FAWM|WEL|Welkom|ZA|ZA-FS|Welkom Airport|-27.997|26.663|9|small|0
FBGZ|GNZ|Ghanzi|BW|BW-GH|Ghanzi Airport|-21.692|21.658|9|small|0
FBJW|JWA|Jwaneng|BW|BW-JW|Jwaneng Airport|-24.602|24.691|9|medium|0
FBKE|BBK|Kasane|BW|BW-CH|Kasane International Airport|-17.832|25.166|3|large|1
FBMN|MUB|Maun|BW|BW-NW|Maun International Airport|-19.970|23.431|1|large|1
FBPM|FRW|Francistown|BW|BW-FR|Phillip Gaonwe Matante International Airport|-21.159|27.469|2|large|1
FBSK|GBE|Gaborone|BW|BW-GA|Sir Seretse Khama International Airport|-24.555|25.918|3|large|1
FBSN|SXN|Sowa|BW|BW-ST|Sua Pan Airport|-20.553|26.116|9|medium|0
FBSP|PKW|Selebi Phikwe|BW|BW-SP|Selebi Phikwe Airport|-22.058|27.829|4|medium|0
FBSW|SWX|Shakawe|BW|BW-NW|Shakawe Airport|-18.374|21.833|9|small|1
FBTS|TBY|Tshabong|BW|BW-KG|Tshabong Airport|-26.035|22.401|9|small|0
FCBB|BZV|Brazzaville|CG|CG-12|Maya-Maya International Airport|-4.252|15.253|1|large|1
FCBD|DJM|Djambala|CG|CG-14|Djambala Airport|-2.517|14.754|9|small|0
FCBM|MUY|Mouyondzi|CG|CG-11|Mouyondzi Airport|-4.015|13.966|9|small|0
FCBS|SIB|Sibiti|CG|CG-2|Sibiti Airport|-3.687|13.374|9|small|0
FCOD|OLL|Oyo|CG|CG-14|Oyo Ollombo Airport|-1.227|15.910|2|medium|0
FCOG|GMM|Gamboma|CG|CG-14|Gamboma Airport|-1.829|15.885|9|small|0
FCOI|ION|Impfondo|CG|CG-7|Impfondo Airport|1.590|18.047|9|small|0
FCOM|MKJ|Makoua|CG|CG-8|Makoua Airport|-0.021|15.578|9|small|0
FCOS|SOE|Souanke|CG|CG-13|Souanke Airport|1.998|14.174|9|small|0
FCOU|OUE||CG|CG-13|Ouesso Airport|1.616|16.038|9|medium|0
FCPA|KMK|Makabana|CG|CG-9|Makabana Airport|-3.483|12.617|9|small|0
FCPP|PNR|Pointe Noire|CG|CG-5|Antonio Agostinho-Neto International Airport|-4.816|11.887|2|large|1
FDMS|MTS|Manzini|SZ|SZ-MA|Matsapha International Airport|-26.529|31.308|3|medium|0
FDNH||Nhlangano|SZ|SZ-SH|Nhlangano Airport|-27.119|31.212|6|small|0
FDSK|SHO|Mpaka|SZ|SZ-LU|King Mswati III International Airport|-26.359|31.717|5|large|1
FDST||Siteki|SZ|SZ-LU|Siteki Airport|-26.472|31.943|5|small|0
FEFA||Alindao|CF|CF-BK|Alindao Airport|5.022|21.199|9|small|0
FEFB||Obo|CF|CF-HM|Poste Airport|5.404|26.487|9|small|0
FEFF|BGF|Bangui|CF|CF-MP|Bangui M'Poko International Airport|4.398|18.519|1|large|1
FEFG|BGU|Bangassou|CF|CF-MB|Bangassou Airport|4.785|22.781|2|small|0
FEFI|IRO|Birao|CF|CF-VK|Birao Airport|10.236|22.717|9|small|0
FEFM|BBY|Bambari|CF|CF-UK|Bambari Airport|5.847|20.650|9|small|0
FEFN|NDL|N'Délé|CF|CF-BB|N'Délé Airport|8.427|20.635|9|small|0
FEFO|BOP|Bouar|CF|CF-NM|Bouar Airport|5.958|15.637|9|small|0
FEFR|BIV|Bria|CF|CF-HK|Bria Airport|6.528|21.989|9|small|0
FEFS|BSN|Bossangoa|CF|CF-AC|Bossangoa Airport|6.492|17.429|9|small|0
FEFT|BBT|Berbérati|CF|CF-HS|Berbérati Airport|4.222|15.786|3|medium|0
FEFY|AIG|Yalinga|CF|CF-HK|Yalinga Airport|6.520|23.260|9|small|0
FGBT|BSG|Bata|GQ|GQ-LI|Bata International Airport|1.905|9.806|2|large|1
FGMY|GEM|Mengomeyén|GQ|GQ-WN|President Obiang Nguema International Airport|1.676|11.025|6|medium|1
FGSL|SSG|Malabo|GQ|GQ-BN|Malabo International Airport|3.755|8.709|4|large|1
FHAW|ASI|Cat Hill|SH|SH-AC|RAF Ascension Island|-7.970|-14.393|0|medium|1
FHSH|HLE|Jamestown|SH|SH-SH|Saint Helena International Airport|-15.959|-5.646|99|medium|1
FIMP|MRU|Plaine Magnien|MU|MU-GP|Sir Seewoosagur Ramgoolam International Airport|-20.430|57.684|0|large|1
FIMR|RRG|Port Mathurin|MU|MU-RO|Sir Charles Gaetan Duval Airport|-19.758|63.361|1|medium|1
FJDG|NKW|Diego Garcia|IO|IO-U-A|Naval Support Facility Diego Garcia|-7.313|72.411|0|medium|0
FKAB||Banyo|CM|CM-AD|Banyo Airport|6.775|11.807|9|small|0
FKAG||Abong M'bang|CM|CM-ES|Abong M'bang Airport|3.967|13.200|9|small|0
FKAO||Bétaré Oya|CM|CM-ES|Bétaré Oya Airport|5.504|14.098|9|small|0
FKKB|KBI|Kribi|CM|CM-SU|Kribi Airport|2.874|9.978|9|small|0
FKKC|TKC|Tiko|CM|CM-SW|Tiko Airport|4.089|9.361|9|medium|0
FKKD|DLA|Douala|CM|CM-LT|Douala International Airport|4.006|9.719|1|large|1
FKKF|MMF|Mamfe|CM|CM-SW|Mamfe Airport|5.704|9.306|9|small|0
FKKI|OUR|Batouri|CM|CM-ES|Batouri Airport|4.475|14.363|9|small|0
FKKL|MVR|Maroua|CM|CM-EN|Salak Airport|10.451|14.257|3|medium|1
FKKM|FOM|Foumban|CM|CM-OU|Foumban Nkounja Airport|5.637|10.751|9|medium|0
FKKN|NGE|N'Gaoundéré|CM|CM-AD|N'Gaoundéré Airport|7.357|13.559|3|medium|1
FKKR|GOU|Garoua|CM|CM-NO|Garoua International Airport|9.335|13.372|2|large|1
FKKV|BPC|Bamenda|CM|CM-NW|Bamenda Airport|6.039|10.123|9|medium|0
FKKY|YAO|Yaoundé|CM|CM-CE|Yaoundé Ville Airport|3.836|11.524|9|medium|0
FKYS|NSI|Yaoundé|CM|CM-CE|Yaoundé Nsimalen International Airport|3.723|11.553|3|large|1
FLBA|MMQ|Mbala|ZM|ZM-05|Mbala Airport|-8.859|31.336|9|small|0
FLCP|CIP|Chipata|ZM|ZM-03|Chipata Airport|-13.558|32.587|9|small|0
FLHN|LVI|Livingstone|ZM|ZM-07|Harry Mwanga Nkumbula International Airport|-17.822|25.820|6|large|1
FLIK||Isoka|ZM|ZM-10|Isoka Airport|-10.162|32.660|9|small|0
FLKB||Kawambwa|ZM|ZM-04|Kawambwa Airport|-9.798|29.092|9|small|0
FLKK|LUN|Lusaka|ZM|ZM-09|Kenneth Kaunda International Airport|-15.331|28.453|1|large|1
FLKO|KMZ|Kaoma|ZM|ZM-01|Kaoma Airport|-14.800|24.783|9|small|0
FLKS|KAA|Kasama|ZM|ZM-05|Kasama Airport|-10.210|31.123|9|small|1
FLKW||Kabwe|ZM|ZM-02|Milliken Airport|-14.451|28.379|9|small|0
FLLC||Lusaka|ZM|ZM-09|Lusaka City Airport|-15.414|28.331|9|medium|0
FLLD||Lundazi|ZM|ZM-03|Lundazi Airport|-12.286|33.186|9|small|0
FLMA|MNS|Mansa|ZM|ZM-04|Mansa Airport|-11.137|28.873|9|small|0
FLMF|MFU|Mfuwe|ZM|ZM-03|Mfuwe International Airport|-13.259|31.937|2|large|1
FLMG|MNR|Mongu|ZM|ZM-01|Mongu Airport|-15.255|23.162|9|medium|0
FLMP||Mpika|ZM|ZM-10|Mpika Airport|-11.899|31.435|9|small|0
FLMW||Mwinilunga|ZM|ZM-06|Mwinilunga Airport|-11.654|24.431|9|small|0
FLND|NLA|Ndola|ZM|ZM-08|Peter Zuze Air Force Base|-12.997|28.664|3|medium|0
FLPA||Kasempa|ZM|ZM-06|Kasempa Airport|-13.440|25.786|9|small|0
FLPE||Petauke|ZM|ZM-03|Petauke Airport|-14.217|31.226|9|small|0
FLPO||Kabompo|ZM|ZM-06|Kabompo Airport|-13.576|24.230|9|small|0
FLSE||Serenje|ZM|ZM-02|Serenje Airport|-13.198|30.240|9|small|0
FLSK|NLA|Ndola|ZM|ZM-08|Simon Mwansa Kapwepwe International Airport|-12.965|28.516|3|large|1
FLSN|SXG|Senanga|ZM|ZM-01|Senanga Airport|-16.113|23.298|9|small|0
FLSS|SJQ|Sesheke|ZM|ZM-01|Sesheke Airport|-17.476|24.306|9|small|0
FLSW|SLI|Solwesi|ZM|ZM-06|Solwesi Airport|-12.174|26.365|9|small|1
FLZB|BBZ|Zambezi|ZM|ZM-06|Zambezi Airport|-13.536|23.106|9|small|0
FMCH|HAH|Moroni|KM|KM-G|Prince Said Ibrahim International Airport|-11.534|43.272|1|medium|1
FMCV|AJN|Ouani|KM|KM-A|Ouani Airport|-12.131|44.430|4|medium|1
FMCZ|DZA|Dzaoudzi|YT|YT-U-A|Dzaoudzi Pamandzi International Airport|-12.809|45.282|3|large|1
FMEE|RUN|Sainte-Marie|RE|RE-SD|Roland Garros Airport|-20.890|55.519|3|large|1
FMEP|ZSE|Saint-Pierre|RE|RE-SR|Saint-Pierre Pierrefonds Airport|-21.319|55.423|6|large|1
FMME|ATJ|Antsirabe|MG|MG-T|Antsirabe Airport|-19.839|47.064|9|small|0
FMMH|VVB|Mahanoro|MG|MG-A|Mahanoro Airport|-19.833|48.800|9|small|0
FMMI|TNR|Antananarivo|MG|MG-T|Ivato International Airport|-18.797|47.479|0|large|1
FMMO|MXT|Maintirano|MG|MG-M|Maintirano Airport|-18.050|44.033|9|small|0
FMMS|SMS|Vohilava|MG|MG-A|Sainte Marie Airport|-17.094|49.816|4|medium|1
FMMT|TMM|Toamasina|MG|MG-A|Toamasina Ambalamanasy Airport|-18.114|49.392|3|large|1
FMMV|MOQ|Morondava|MG|MG-U|Morondava Airport|-20.285|44.318|9|medium|1
FMNA|DIE|Antisiranana|MG|MG-D|Arrachart Airport|-12.349|49.292|4|medium|1
FMND|ZWA||MG|MG-D|Andapa Airport|-14.652|49.621|9|medium|0
FMNH|ANM|Antsirabe|MG|MG-D|Antsirabe Airport|-14.999|50.320|9|medium|0
FMNL|HVA|Analalava|MG|MG-M|Analalava Airport|-14.630|47.764|9|medium|0
FMNM|MJN|Mahajanga|MG|MG-M|Amborovy Airport|-15.667|46.351|2|large|1
FMNN|NOS|Nosy Be|MG|MG-D|Nosy Be International Airport|-13.312|48.315|2|large|1
FMNQ|BPY|Besalampy|MG|MG-M|Besalampy Airport|-16.745|44.482|9|medium|1
FMNS|SVB|Sambava|MG|MG-D|Sambava Airport|-14.279|50.175|9|medium|1
FMNV|VOH|Vohemar|MG|MG-D|Vohemar Airport|-13.376|50.003|9|medium|0
FMSD|FTU|Tôlanaro|MG|MG-U|Tôlanaro Airport|-25.038|46.956|1|medium|1
FMSF|WFI|Fianarantsoa|MG|MG-F|Fianarantsoa Airport|-21.442|47.112|9|medium|0
FMSG|RVA|Farafangana|MG|MG-F|Farafangana Airport|-22.805|47.821|9|small|0
FMSM|MNJ|Mananjary|MG|MG-F|Mananjary Airport|-21.202|48.358|9|medium|1
FMSR|MXM|Morombe|MG|MG-U|Morombe Airport|-21.754|43.375|9|medium|0
FMST|TLE|Toliara|MG|MG-U|Toliara Airport|-23.383|43.728|9|medium|1
FNBC|SSY|Mbanza Congo|AO|AO-ZAI|Mbanza Congo Airport|-6.270|14.247|3|medium|1
FNBG|BUG|Benguela|AO|AO-BGU|Benguela Airport|-12.609|13.404|6|medium|0
FNBJ|NBJ|Luanda (Ícolo e Bengo)|AO|AO-LUA|Dr. Antonio Agostinho Neto International Airport|-9.051|13.499|4|large|1
FNCA|CAB|Cabinda|AO|AO-CAB|Cabinda Airport|-5.598|12.188|4|medium|1
FNCT|CBT|Catumbela|AO|AO-BGU|Catumbela Airport|-12.479|13.487|2|medium|1
FNDU|DUE|Chitato|AO|AO-LNO|Dundo Airport|-7.401|20.819|3|medium|1
FNGI|VPE|Ngiva|AO|AO-CNN|Ngjiva Pereira Airport|-17.044|15.684|4|medium|1
FNHU|NOV|Huambo|AO|AO-HUA|Albano Machado Airport|-12.809|15.761|3|medium|1
FNKU|SVP|Kuito|AO|AO-BIE|Kuito Airport|-12.405|16.947|3|medium|0
FNLU|LAD|Luanda|AO|AO-LUA|Quatro de Fevereiro International Airport|-8.858|13.231|0|large|0
FNMA|MEG|Malanje|AO|AO-MAL|Malanje Airport|-9.525|16.312|3|medium|1
FNMO|MSZ|Moçâmedes|AO|AO-NAM|Welwitschia Mirabilis International Airport|-15.261|12.147|3|medium|1
FNSA|VHC|Saurimo|AO|AO-LSU|Saurimo Airport|-9.689|20.432|3|medium|0
FNSO|SZA|Soyo|AO|AO-ZAI|Soyo Airport|-6.141|12.372|3|medium|1
FNSU|NDD|Sumbe|AO|AO-CUS|Sumbe Airport|-11.168|13.848|3|medium|0
FNUB|SDD|Lubango|AO|AO-HUI|Lubango Mukanka International Airport|-14.925|13.577|1|medium|1
FNUE|LUO|Luena|AO|AO-MOX|Luena Airport|-11.768|19.898|1|medium|0
FNUG|UGO|Uige|AO|AO-UIG|Uige Airport|-7.603|15.028|3|medium|0
FOGK|KOU|Koulamoutou|GA|GA-7|Koulamoutou Mabimbi Airport|-1.185|12.441|99|medium|0
FOGM|MJL|Mouila|GA|GA-4|Mouilla Ville Airport|-1.845|11.057|2|medium|0
FOGO|OYE|Oyem|GA|GA-9|Oyem Airport|1.543|11.581|3|medium|1
FOGR|LBQ|Lambarene|GA|GA-3|Lambarene Airport|-0.704|10.246|3|medium|0
FOOB|BMM|Bitam|GA|GA-9|Bitam Airport|2.076|11.493|4|medium|0
FOOD|MFF|Moanda|GA|GA-2|Moanda Airport|-1.527|13.251|9|small|0
FOOE|MKB|Mekambo|GA|GA-6|Mekambo Airport|0.977|13.968|9|small|0
FOOG|POG|Port Gentil|GA|GA-8|Port Gentil International Airport|-0.712|8.754|0|large|1
FOOK|MKU|Makokou|GA|GA-6|Makokou Airport|0.579|12.891|3|medium|1
FOOL|LBV|Libreville|GA|GA-1|Libreville Leon M'ba International Airport|0.459|9.412|3|large|1
FOOM|MZC|Mitzic|GA|GA-9|Mitzic Airport|0.783|11.550|9|small|0
FOON|MVB|Franceville|GA|GA-2|M'Vengue El Hadj Omar Bongo Ondimba International Airport|-1.656|13.438|2|medium|1
FOOR|LTL|Lastourville|GA|GA-7|Lastourville Airport|-0.827|12.749|4|small|0
FOOT|TCH|Tchibanga|GA|GA-5|Tchibanga Airport|-2.888|10.955|4|small|0
FOOY|MYB|Mayumba|GA|GA-5|Mayumba Airport|-3.458|10.677|9|small|0
FPPR|PCP|São Tomé & Príncipe|ST|ST-P|Principe Airport|1.661|7.411|9|medium|1
FPST|TMS|São Tomé|ST|ST-01|São Tomé International Airport|0.378|6.712|2|large|1
FQBR|BEW|Beira|MZ|MZ-S|Beira International Airport|-19.796|34.908|3|large|1
FQCB|FXO|Cuamba|MZ|MZ-A|Cuamba Airport|-14.815|36.530|9|small|0
FQCH|VPY|Chimoio|MZ|MZ-B|Chimoio Airport|-19.151|33.429|3|medium|1
FQIN|INH|Inhambane|MZ|MZ-I|Inhambane Airport|-23.876|35.409|3|medium|1
FQLC|VXC|Lichinga|MZ|MZ-A|Lichinga Airport|-13.274|35.266|2|medium|1
FQLU|LFB|Lumbo|MZ|MZ-N|Lumbo Airport|-15.033|40.672|9|small|0
FQMA|MPM|Maputo|MZ|MZ-MPM|Maputo Airport|-25.921|32.573|2|large|1
FQMP|MZB|Mocímboa da Praia|MZ|MZ-P|Mocímboa da Praia Airport|-11.362|40.355|9|medium|0
FQNC|MNC|Nacala|MZ|MZ-N|Nacala International Airport|-14.488|40.712|3|medium|1
FQNP|APL|Nampula|MZ|MZ-N|Nampula Airport|-15.106|39.282|3|large|1
FQPB|POL|Pemba|MZ|MZ-P|Pemba Airport|-12.993|40.525|2|medium|1
FQQL|UEL|Quelimane|MZ|MZ-Q|Quelimane Airport|-17.855|36.869|0|medium|1
FQTT|TET|Tete|MZ|MZ-T|Tete Airport|-16.105|33.640|2|large|1
FQVL|VNX|Vilanculo|MZ|MZ-I|Vilankulo Airport|-22.018|35.313|2|medium|1
FQXA|VJB|Xai-Xai|MZ|MZ-G|Xai-Xai Chongoene Airport|-24.893|33.753|3|small|1
FSIA|SEZ|Victoria|SC|SC-20|Seychelles International Airport|-4.674|55.522|0|large|1
FSPP|PRI|Praslin Island|SC|SC-14|Praslin Island Airport|-4.319|55.692|5|medium|1
FTTA|SRH|Sarh|TD|TD-MC|Sarh Airport|9.144|18.374|3|small|0
FTTC|AEH|Abeche|TD|TD-OD|Abeche Airport|13.847|20.844|1|medium|0
FTTD|MQQ|Moundou|TD|TD-LO|Moundou Airport|8.629|16.074|3|medium|0
FTTJ|NDJ|N'Djamena|TD|TD-ND|N'Djamena International Airport|12.134|15.034|0|large|1
FTTL|OTC|Bol|TD|TD-LC|Bol-Berim Airport|13.444|14.739|9|small|0
FTTN|AMC|Am Timan|TD|TD-SA|Am Timan Airport|11.034|20.274|9|small|0
FTTP|PLF|Pala|TD|TD-MO|Pala Airport|9.378|14.925|9|small|0
FTTY|FYT|Faya-Largeau|TD|TD-BO|Faya-Largeau Airport|17.917|19.111|2|medium|0
FVBB||Beitbridge|ZW|ZW-MS|Beitbridge Airport|-22.198|30.013|9|small|0
FVBI||Binga|ZW|ZW-MN|Binga Airport|-17.648|27.317|9|small|0
FVCH|CHJ|Chipinge|ZW|ZW-MA|Chipinge Airport|-20.207|32.628|9|small|0
FVCZ|BFO|Chiredzi|ZW|ZW-MV|Buffalo Range Airport|-21.008|31.579|3|medium|0
FVFA|VFA|Victoria Falls|ZW|ZW-MN|Victoria Falls International Airport|-18.097|25.837|5|large|1
FVGO||Gokwe|ZW|ZW-MI|Gokwe Airport|-18.239|28.966|9|small|0
FVJN|BUQ|Bulawayo|ZW|ZW-BU|Joshua Mqabuko Nkomo International Airport|-20.016|28.623|3|large|1
FVKB|KAB|Kariba|ZW|ZW-MW|Kariba Airport|-16.520|28.885|3|medium|1
FVMT||Mutoko|ZW|ZW-ME|Mutoko Airport|-17.432|32.185|9|medium|0
FVMV|MVZ|Masvingo|ZW|ZW-MV|Masvingo International Airport|-20.055|30.859|4|medium|0
FVRG|HRE|Harare|ZW|ZW-HA|Robert Gabriel Mugabe International Airport|-17.932|31.093|2|large|1
FVTL|GWE|Gweru|ZW|ZW-MI|Josiah Tungamirai Air Force Base|-19.437|29.862|4|medium|0
FVWN|HWN|Gwayi River Farms|ZW|ZW-MN|Hwange National Park Airport|-18.630|27.021|3|medium|0
FWCL|BLZ|Blantyre|MW|MW-BL|Chileka International Airport|-15.677|34.972|3|large|1
FWCT||Chitipa|MW|MW-CT|Chitipa Airport|-9.700|33.267|9|small|0
FWKA|KGJ|Karonga|MW|MW-KR|Karonga Airport|-9.954|33.893|9|medium|0
FWKI|LLW|Lumbadzi|MW|MW-LI|Kamuzu International Airport|-13.789|33.781|3|large|1
FWMY|MYZ|Monkey Bay|MW|MW-MG|Monkey Bay Airport|-14.084|34.920|9|small|0
FWMZ||Mzimba|MW|MW-MZ|Mzimba Airport|-11.883|33.617|9|small|0
FWSM|LMB|Salima|MW|MW-SA|Salima Airport|-13.756|34.584|9|small|0
FWUU|ZZU|Mzuzu|MW|MW-MZ|Mzuzu Airport|-11.445|34.012|3|medium|0
FXMM|MSU|Maseru(Mazenod)|LS|LS-A|Moshoeshoe I International Airport|-29.456|27.554|3|large|1
FXMU||Foso|LS|LS-A|Mejametalana Air Base|-29.303|27.503|9|small|0
FYAB||Aroab|NA|NA-KA|Aroab B Airport|-26.776|19.633|3|small|0
FYAN||Aranos|NA|NA-HA|Aranos Airport|-24.128|19.115|4|small|0
FYAS||Aus|NA|NA-KA|Aus Airport|-26.668|16.293|4|small|0
FYBG|BQI|Bagani|NA|NA-KE|Bagani Airport|-18.118|21.623|3|small|0
FYEN||Eenhana|NA|NA-OW|Eenhana Airport|-17.483|16.322|5|small|0
FYGB|GOG|Gobabis|NA|NA-OH|Gobabis Airport|-22.504|18.973|3|small|0
FYGF|GFY|Grootfontein|NA|NA-OD|Grootfontein Airport|-19.602|18.123|3|medium|0
FYGO||Gobabeb|NA|NA-ER|Gobabeb Airfield|-23.544|15.045|5|small|0
FYHN||Henties Bay|NA|NA-ER|Henties Bay Airport|-22.103|14.303|4|small|0
FYKB|KAS|Karasburg|NA|NA-KA|Karasburg Airport|-28.030|18.738|3|small|0
FYKM|MPA|Mpacha|NA|NA-CA|Katima Mulilo Airport|-17.634|24.177|4|medium|1
FYKT|KMP|Keetmanshoop|NA|NA-KA|Keetmanshoop Airport|-26.540|18.111|3|medium|0
FYKX||Khorixas|NA|NA-KU|Khorixas Airport|-20.366|15.059|4|small|0
FYLZ|LUD|Luderitz|NA|NA-KA|Luderitz Airport|-26.687|15.243|3|medium|1
FYMH||Maltahoehe|NA|NA-HA|Maltahoehe Airstrip|-24.770|16.978|4|small|0
FYML||Mariental|NA|NA-HA|Mariental Airport|-24.605|17.925|3|medium|0
FYOA|OND|Ondangwa|NA|NA-ON|Ondangwa Airport|-17.878|15.953|2|medium|1
FYOG|OMD|Oranjemund|NA|NA-KA|Oranjemund Airport|-28.585|16.446|3|medium|1
FYOH||Okahao|NA|NA-OS|Okahao Airport|-17.881|15.076|2|small|0
FYOJ||Outjo|NA|NA-KU|Outjo Airport|-20.075|16.125|9|small|0
FYOM||Omaruru|NA|NA-ER|Omaruru Airport|-21.415|15.938|3|small|0
FYOO|OKF|Okaukuejo|NA|NA-KU|Okaukuejo Airport|-19.149|15.912|3|small|0
FYOP|OPW|Opuwa|NA|NA-KU|Opuwa Airport|-18.056|13.852|4|small|0
FYOS|OHI|Oshakati|NA|NA-ON|Oshakati Airport|-17.797|15.699|6|small|0
FYOW|OTJ|Otjiwarongo|NA|NA-OD|Otjiwarongo Airport|-20.433|16.661|3|small|0
FYRH||Rehoboth|NA|NA-HA|Rehoboth (Oanob Resort) Airport|-23.313|17.042|4|small|0
FYRU|NDU|Rundu|NA|NA-KE|Rundu Airport|-17.956|19.719|2|medium|1
FYTE|TCY|Terrace Bay|NA|NA-KU|Terrace Bay Airport|-19.972|13.025|3|small|0
FYTK||Tsumkwe|NA|NA-OD|Tsumkwe Airport|-19.585|20.453|3|small|0
FYTM|TSB|Tsumeb|NA|NA-OT|Tsumeb Airport|-19.262|17.733|5|medium|0
FYWB|WVB|Walvis Bay(Rooikop)|NA|NA-ER|Walvis Bay International Airport|-22.979|14.647|0|large|1
FYWE|ERS|Windhoek|NA|NA-KH|Eros Airport|-22.605|17.079|6|medium|1
FYWH|WDH|Windhoek|NA|NA-KH|Hosea Kutako International Airport|-22.480|17.471|1|large|1
FZAA|FIH|Kinshasa|CD|CD-KN|Ndjili International Airport|-4.386|15.445|5|large|1
FZAG|MNB|Muanda|CD|CD-BC|Muanda Airport|-5.931|12.351|9|small|0
FZAM|MAT|Matadi|CD|CD-BC|Tshimpi Airport|-5.800|13.440|9|small|0
FZAN||Inga|CD|CD-BC|Inga Airport|-5.531|13.579|9|small|0
FZBA|INO|Inongo|CD|CD-MN|Inongo Airport|-1.947|18.286|9|small|1
FZBO|FDU|Bandundu|CD|CD-KL|Bandundu Airport|-3.311|17.382|9|medium|1
FZCA|KKW|Kikwit|CD|CD-KL|Kikwit Airport|-5.036|18.786|9|medium|1
FZEA|MDK|Mbandaka|CD|CD-EQ|Mbandaka Airport|0.023|18.289|9|medium|1
FZFK|GMA|Gemena|CD|CD-SU|Gemena Airport|3.235|19.771|9|medium|1
FZGN|BNB|Boende|CD|CD-TU|Boende Airport|-0.287|20.884|9|small|1
FZIA|||CD|CD-TO|Kisangani Simisini Airport|0.517|25.155|9|small|0
FZIC|FKI|Kisangani|CD|CD-TO|Bangoka International Airport|0.482|25.338|2|large|1
FZMB|RUE|Butembo|CD|CD-NK|Rughenda Airfield|0.117|29.313|9|small|0
FZNA|GOM|Goma|CD|CD-NK|Goma International Airport|-1.667|29.238|4|large|1
FZNC||Rutshuru|CD|CD-NK|Rutshuru Airport|-1.167|29.417|9|small|0
FZOA|KND|Kindu|CD|CD-MA|Kindu Airport|-2.919|25.915|9|medium|1
FZQA|FBM|Lubumbashi|CD|CD-HK|Lubumbashi International Airport|-11.591|27.531|1|large|1
FZQM|KWZ|Kolwezi|CD|CD-LU|Kolwezi Airport|-10.766|25.506|9|medium|1
FZRA|MNO|Manono|CD|CD-TA|Manono Airport|-7.289|27.394|9|small|0
FZRF|FMI|Kalemie|CD|CD-TA|Kalemie Airport|-5.876|29.250|4|medium|1
FZRQ|KOO|Kongolo|CD|CD-TA|Kongolo Airport|-5.394|26.990|9|small|0
FZSA||Lumwe|CD|CD-HL|Kamina Air Base|-8.642|25.253|9|medium|0
FZUA|KGA|Kananga|CD|CD-KC|Kananga Airport|-5.900|22.469|9|medium|1
FZUK|TSH|Tshikapa|CD|CD-KS|Tshikapa Airport|-6.438|20.795|9|small|0
FZVA|LJA|Lodja|CD|CD-SA|Lodja Airport|-3.463|23.615|9|small|0
FZVS|PFR|Ilebo|CD|CD-KS|Ilebo Airport|-4.330|20.590|9|small|1
FZWA|MJM|Mbuji Mayi|CD|CD-KE|Mbuji Mayi Airport|-6.121|23.569|0|medium|1
GABG||Bougouni|ML|ML-3|Bougouni Airport|11.442|-7.507|9|small|0
GABS|BKO|Bamako|ML|ML-2|Modibo Keita International Airport|12.534|-7.950|1|large|1
GAGO|GAQ|Gao|ML|ML-7|Gao International Airport|16.248|-0.005|2|medium|1
GAKA|KNZ|Kenieba|ML|ML-1|Kenieba Airport|12.839|-11.253|9|small|0
GAKD|KYS|Kayes|ML|ML-1|Kayes Dag Dag Airport|14.483|-11.399|2|medium|1
GAKL||Kidal|ML|ML-8|Kidal Airport|18.433|1.417|9|small|0
GAMB|MZI|Sévaré|ML|ML-5|Mopti Airport|14.513|-4.080|1|medium|1
GAMK||Menaka|ML|ML-7|Menaka Airport|15.929|2.347|9|small|0
GANK|NRM|Keibane|ML|ML-2|Nara Airport|15.229|-7.262|9|small|0
GANR|NIX|Nioro du Sahel|ML|ML-1|Nioro du Sahel Airport|15.238|-9.576|4|small|0
GATB|TOM|Timbuktu|ML|ML-7|Tombouktou Airport|16.730|-3.008|3|large|1
GATS|||ML|ML-7|Tessalit Airport|20.243|0.977|9|small|0
GBYD|BJL|Banjul (Yundum)|GM|GM-W|Banjul International Airport|13.338|-16.652|1|large|1
GCFV|FUE|El Matorral|ES|ES-CN|Fuerteventura Airport|28.453|-13.864|5|large|1
GCGM|GMZ|Alajero, La Gomera Island|ES|ES-CN|La Gomera Airport|28.030|-17.215|5|small|1
GCHI|VDE|El Hierro Island|ES|ES-CN|El Hierro Airport|27.815|-17.887|3|medium|1
GCLA|SPC|Sta Cruz de la Palma, La Palma Island|ES|ES-CN|La Palma Airport|28.626|-17.756|4|medium|1
GCLP|LPA|Gran Canaria Island|ES|ES-CN|Gran Canaria Airport|27.932|-15.387|3|large|1
GCRR|ACE|San Bartolomé|ES|ES-CN|César Manrique-Lanzarote Airport|28.945|-13.605|3|large|1
GCTS|TFS|Tenerife|ES|ES-CN|Tenerife Sur Airport|28.044|-16.573|1|large|1
GCXO|TFN|Tenerife|ES|ES-CN|Tenerife Norte-Ciudad de La Laguna Airport|28.483|-16.342|5|large|1
GECE|JCU|Ceuta|ES|ES-CE|Ceuta Heliport|35.893|-5.306|5|heliport|1
GEML|MLN|Melilla|ES|ES-ML|Melilla Airport|35.280|-2.956|4|medium|1
GFLL|FNA|Freetown (Lungi-Town)|SL|SL-N|Lungi International Airport|8.616|-13.195|3|large|1
GGBF||Bafatá|GW|GW-BA|Bafatá Airport|12.176|-14.658|9|small|0
GGOV|OXB|Bissau|GW|GW-BS|Osvaldo Vieira International Airport|11.894|-15.654|1|large|1
GLRB|ROB|Monrovia|LR|LR-MG|Roberts International Airport|6.234|-10.362|0|large|1
GMAA||Inezgane|MA|MA-09|Inezgane Airport|30.381|-9.546|9|small|0
GMAD|AGA|Agadir (Temsia)|MA|MA-09|Al Massira Airport|30.322|-9.412|3|large|1
GMAG|GLN|Guelmim|MA|MA-10|Guelmim Airport|29.027|-10.050|3|small|0
GMAT|TTA|Tan Tan|MA|MA-10|Tan Tan Airport|28.448|-11.162|3|medium|1
GMAZ|OZG|Zagora|MA|MA-08|Zagora Airport|30.266|-5.861|3|large|1
GMFB|UAR|Bouarfa|MA|MA-02|Bouarfa Airport|32.514|-1.983|4|medium|1
GMFF|FEZ|Saïss|MA|MA-03|Fes Saïss International Airport|33.927|-4.978|3|large|1
GMFI||Ifran|MA|MA-03|Ifran Airport|33.505|-5.153|9|small|0
GMFK|ERH|Errachidia|MA|MA-08|Moulay Ali Cherif Airport|31.948|-4.398|3|medium|1
GMFM|MEK|Meknes|MA|MA-03|Bassatine Airport|33.879|-5.515|5|medium|0
GMFO|OUD|Ahl Angad|MA|MA-02|Oujda Angads Airport|34.790|-1.926|2|large|1
GMFZ||Taza|MA|MA-03|Taza Airport|34.232|-3.947|9|small|0
GMMB|GMD|Ben Slimane|MA|MA-06|Ben Slimane Airport|33.655|-7.221|5|small|0
GMMD|BEM|Oulad Yaich|MA|MA-05|Beni Mellal Airport|32.402|-6.316|3|large|1
GMME|RBA|Rabat|MA|MA-04|Rabat-Salé Airport|34.051|-6.752|3|large|1
GMMH|VIL|Dakhla|EH|EH-U-A|Dakhla Airport|23.718|-15.932|1|large|1
GMMI|ESU|Essaouira|MA|MA-07|Essaouira-Mogador Airport|31.397|-9.682|4|medium|1
GMML|EUN|El Aaiún|EH|EH-U-A|Laayoune Hassan I International Airport|27.142|-13.225|2|large|1
GMMN|CMN|Casablanca|MA|MA-06|Mohammed V International Airport|33.367|-7.590|0|large|1
GMMP|NNA|Kenitra|MA|MA-04|Kenitra Air Base|34.299|-6.596|5|medium|0
GMMW|NDR|Al Aaroui|MA|MA-02|Nador Al Aaroui International Airport|34.989|-3.028|5|large|1
GMMX|RAK|Marrakesh|MA|MA-07|Marrakesh Menara Airport|31.605|-8.036|2|large|1
GMMZ|OZZ|Ouarzazate|MA|MA-08|Ouarzazate International Airport|30.939|-6.909|3|large|1
GMTA|AHU|Al Hoceima|MA|MA-01|Cherif Al Idrissi Airport|35.177|-3.840|3|medium|1
GMTN|TTU|Tétouan|MA|MA-01|Sania Ramel Airport|35.594|-5.320|5|large|1
GMTT|TNG|Tangier|MA|MA-01|Tangier Ibn Battuta Airport|35.732|-5.921|4|large|1
GOBD|DSS|Dakar|SN|SN-DK|Blaise Diagne International Airport|14.671|-17.073|4|large|1
GOGG|ZIG|Ziguinchor|SN|SN-ZG|Ziguinchor Airport|12.556|-16.283|5|medium|1
GOGS|CSK|Cap Skirring|SN|SN-ZG|Cap Skirring Airport|12.395|-16.748|4|medium|1
GOOG||Linguère|SN|SN-LG|Linguère Airport|15.402|-15.081|3|small|0
GOOK|KLC|Kaolack|SN|SN-FK|Kaolack Airport|14.147|-16.051|4|medium|0
GOOY|DKR|Dakar|SN|SN-DK|Léopold Sédar Senghor International Airport|14.742|-17.479|2|large|0
GOSM|MAX|Ouro Sogui|SN|SN-MT|Ouro Sogui Airport|15.594|-13.323|3|medium|0
GOSP|POD|Podor|SN|SN-SL|Podor Airport|16.678|-14.965|3|small|0
GOSS|XLS|Saint Louis|SN|SN-SL|Saint Louis Airport|16.050|-16.461|3|medium|0
GOTK|KGG|Kédougou|SN|SN-TC|Kédougou Airport|12.572|-12.220|3|medium|0
GOTT|TUD|Tambacounda|SN|SN-TC|Tambacounda Airport|13.737|-13.653|3|medium|0
GQNA|AEO|Aioun El Atrouss|MR|MR-02|Aioun el Atrouss Airport|16.711|-9.638|9|small|0
GQNB|OTL|Boutilimit|MR|MR-06|Boutilimit Airport|17.528|-14.714|9|small|0
GQND|TIY|Tidjikja|MR|MR-09|Tidjikja Airport|18.570|-11.424|9|small|0
GQNF|KFA|Kiffa|MR|MR-03|Kiffa Airport|16.590|-11.406|9|small|0
GQNI|EMN|Néma|MR|MR-01|Néma Airport|16.622|-7.317|2|small|0
GQNJ|AJJ|Akjoujt|MR|MR-12|Akjoujt Airport|19.728|-14.377|9|small|0
GQNK|KED|Kaédi|MR|MR-04|Kaédi Airport|16.160|-13.508|9|small|0
GQNO|NKC|Nouakchott|MR|MR-NKC|Nouakchott–Oumtounsy International Airport|18.310|-15.970|0|large|1
GQNR||Rosso|MR|MR-06|Rosso Airport|16.548|-15.790|9|small|0
GQPA|ATR|Atar|MR|MR-07|Atar International Airport|20.506|-13.044|2|medium|0
GQPP|NDB|Nouadhibou|MR|MR-08|Nouadhibou International Airport|20.932|-17.030|2|large|1
GQPT||Bir Moghrein|MR|MR-11|Bir Moghrein Airport|25.184|-11.609|9|small|0
GQPZ|OUZ|Zouérate|MR|MR-11|Tazadit Airport|22.757|-12.482|2|medium|1
GUCY|CKY|Conakry|GN|GN-C|Ahmed Sékou Touré International Airport|9.577|-13.612|2|large|1
GUFH|FAA|Faranah|GN|GN-F|Faranah Airport|10.035|-10.770|9|small|0
GUKU|KSI|Kissidougou|GN|GN-F|Kissidougou Airport|9.161|-10.124|9|small|0
GULB|LEK|Labé|GN|GN-L|Tata Airport|11.338|-12.291|9|small|0
GUMA|MCA|Macenta|GN|GN-N|Macenta Airport|8.481|-9.526|9|small|0
GUNZ|NZE|Nzérékoré|GN|GN-N|Nzérékoré Airport|7.810|-8.702|3|small|0
GUOK|BKJ|Boké|GN|GN-B|Boké Baralande Airport|10.966|-14.281|9|small|0
GUSI|GII|Siguiri|GN|GN-K|Siguiri Airport|11.400|-9.188|9|small|0
GVAC|SID|Espargos|CV|CV-B|Amílcar Cabral International Airport|16.741|-22.949|1|large|1
GVBA|BVC|Rabil|CV|CV-B|Aristides Pereira International Airport|16.136|-22.889|5|large|1
GVNP|RAI|Praia|CV|CV-S|Nelson Mandela International Airport|14.941|-23.485|3|large|1
GVSV|VXE|São Pedro|CV|CV-B|Cesaria Evora International Airport|16.833|-25.055|3|large|1
HAAB|ADD|Addis Ababa|ET|ET-AA|Addis Ababa Bole International Airport|8.978|38.799|0|large|1
HAAM|AMH|Arba Minch|ET|ET-SN|Arba Minch Airport|6.039|37.590|9|medium|1
HAAX|AXU|Axum|ET|ET-TI|Axum Airport|14.147|38.773|9|medium|1
HABC|BCO|Baco|ET|ET-SN|Baco Airport|5.783|36.550|9|small|0
HABD|BJR|Bahir Dar|ET|ET-AM|Bahir Dar Airport|11.608|37.322|3|medium|1
HADC|DSE|Dessie|ET|ET-AM|Kombolcha Airport|11.110|39.726|9|small|1
HADM|DBM|Debre Markos|ET|ET-AM|Debre Markos Airport|10.322|37.742|9|small|1
HADR|DIR|Dire Dawa|ET|ET-DD|Aba Tenna Dejazmach Yilma International Airport|9.624|41.855|3|large|1
HAGH|GNN|Ghinnir|ET|ET-OR|Ghinnir Airport|7.150|40.717|9|small|0
HAGN|GDQ|Azezo|ET|ET-AM|Gondar Airport|12.520|37.434|9|medium|1
HAGO|GDE|Gode|ET|ET-SO|Gode Airport|5.935|43.579|9|medium|1
HAGR|GOR|Gore|ET|ET-OR|Gore Airport|8.161|35.553|9|small|0
HAHM|QHR|Debre Zeyit|ET|ET-OR|Harar Meda Airport|8.716|39.006|9|medium|0
HAJJ|JIJ|Jijiga|ET|ET-SO|Gerad Wilwal International Airport|9.332|42.912|3|large|1
HAJM|JIM|Jimma|ET|ET-OR|Jimma Airport|7.666|36.817|9|medium|1
HAKD|ABK|Kebri Dahar|ET|ET-SO|Kebri Dahar Airport|6.733|44.241|9|medium|1
HALA|AWA|Hawassa|ET|ET-XSD|Hawassa International Airport|7.101|38.396|9|large|1
HAMK|MQX|Mekele|ET|ET-TI|Mekele Alula Aba Nega Airport|13.467|39.534|3|medium|1
HANG|EGL|Negele Borana|ET|ET-OR|Negele Borena Geda Airport|5.290|39.702|9|medium|0
HASO|ASO|Asosa|ET|ET-BE|Asosa Airport|10.019|34.586|9|medium|1
HBBA|BJM|Bujumbura|BI|BI-BM|Bujumbura Melchior Ndadaye International Airport|-3.324|29.319|3|large|1
HCGR|GGR|Garowe|SO|SO-NU|Garowe Airport|8.458|48.568|6|small|1
HCMF|BSA|Bosaso|SO|SO-BR|Bender Qassim International Airport|11.275|49.139|1|large|1
HCMH|HGA|Hargeisa|SO|SO-WO|Egal International Airport|9.514|44.083|2|large|1
HCMI|BBO|Berbera|SO|SO-WO|Berbera Airport|10.385|44.937|7|medium|1
HCMM|MGQ|Mogadishu|SO|SO-BN|Aden Adde International Airport|2.014|45.305|1|large|1
HCMN|BLW|Beledweyne|SO|SO-HI|Beledweyne Airport|4.767|45.239|9|small|1
HCMV|BUO|Burao|SO|SO-TO|Burao Airport|9.527|45.555|4|small|0
HDAM|JIB|Djibouti City|DJ|DJ-DJ|Djibouti-Ambouli Airport|11.547|43.160|3|large|1
HEAL|DBB|El Alamein|EG|EG-MT|El Alamein International Airport|30.924|28.462|4|large|1
HEAR|AAC|El Arish|EG|EG-SIN|El Arish International Airport|31.055|33.828|3|large|1
HEAT|ATZ|Asyut|EG|EG-AST|Asyut International Airport|27.046|31.013|2|large|1
HEAX|HBE|Alexandria|EG|EG-ALX|Alexandria International Airport|30.932|29.696|3|large|1
HEBL|ABS|Abu Simbel|EG|EG-ASN|Abu Simbel Airport|22.376|31.612|2|medium|1
HECA|CAI|Cairo|EG|EG-C|Cairo International Airport|30.112|31.397|0|large|1
HECP|CCE|New Cairo|EG|EG-C|Capital International Airport|30.065|31.840|5|medium|1
HEGN|HRG|Hurghada|EG|EG-BA|Hurghada International Airport|27.177|33.797|4|large|1
HEIS||Al Ismailiyya|EG|EG-IS|Al Ismailiyya Air Base|30.598|32.236|4|medium|0
HELX|LXR|Luxor|EG|EG-LX|Luxor International Airport|25.671|32.706|3|large|1
HEMA|RMF|Marsa Alam|EG|EG-BA|Marsa Alam International Airport|25.556|34.592|3|large|1
HEMM|MUH|Marsa Matruh|EG|EG-MT|Mersa Matruh International Airport|31.324|27.222|2|large|1
HEOC||6th of October|EG|EG-C|October Airport|29.813|30.823|5|small|0
HEOW|GSQ|Sharq El Owainat|EG|EG-WAD|El Owainat East International Airport|22.584|28.722|3|small|0
HEPS|PSD|Port Said|EG|EG-PTS|Port Said International Airport|31.279|32.241|3|large|1
HESC|SKV|Saint Catherine|EG|EG-JS|Saint Catherine International Airport|28.684|34.064|4|medium|0
HESG|HMB|Suhaj|EG|EG-SHG|Suhaj International Airport|26.343|31.743|4|large|1
HESH|SSH|Sharm El Sheikh|EG|EG-JS|Sharm El Sheikh International Airport|27.977|34.395|3|large|1
HESN|ASW|Aswan|EG|EG-ASN|Aswan International Airport|23.961|32.820|1|large|1
HESX|SPX|Al Jiza|EG|EG-GZ|Sphinx International Airport|30.108|30.896|5|large|1
HETB|TCP|Taba|EG|EG-JS|Taba International Airport|29.594|34.776|6|medium|1
HETR|ELT|At Tur|EG|EG-JS|At Tur Airport|28.209|33.645|5|small|0
HHAS|ASM|Asmara|ER|ER-SK|Asmara International Airport|15.292|38.911|9|medium|1
HJJJ|JUB|Juba|SS|SS-EC|Juba International Airport|4.872|31.601|2|large|1
HKEL|EDL|Eldoret|KE|KE-27|Eldoret International Airport|0.404|35.239|3|large|1
HKEM||Embu|KE|KE-14|Embu Airport|-0.575|37.497|3|small|0
HKGA|GAS|Garissa|KE|KE-07|Garissa Airport|-0.464|39.648|2|small|0
HKIS||Isiolo|KE|KE-11|Isiolo Airport|0.338|37.592|9|small|0
HKJK|NBO|Nairobi|KE|KE-47|Jomo Kenyatta International Airport|-1.319|36.928|0|large|1
HKKG|GGM|Kakamega|KE|KE-37|Kakamega Airport|0.271|34.788|5|small|0
HKKI|KIS|Kisumu|KE|KE-42|Kisumu International Airport|-0.086|34.729|4|large|1
HKKR|KEY|Kericho|KE|KE-35|Kericho Airport|-0.390|35.242|5|small|0
HKKS||Kisii|KE|KE-45|Kisii Airport|-0.673|34.691|3|small|0
HKKT|KTL|Kitale|KE|KE-26|Kitale Airport|0.972|34.959|4|medium|0
HKLO|LOK|Lodwar|KE|KE-23|Lodwar Airport|3.122|35.609|3|medium|0
HKLU|LAU|Lamu|KE|KE-05|Manda Airport|-2.252|40.913|5|medium|1
HKMA|NDE|Mandera|KE|KE-09|Mandera Airport|3.934|41.844|3|small|0
HKMB|RBT|Marsabit|KE|KE-10|Marsabit Airport|2.344|38.000|3|small|0
HKMK|JJM|Meru-Kinna|KE|KE-12|Mulika Lodge Airport|0.165|38.195|3|small|1
HKML|MYD|Malindi|KE|KE-03|Malindi International Airport|-3.229|40.102|3|medium|1
HKMO|MBA|Mombasa|KE|KE-01|Moi International Airport|-4.035|39.594|2|large|1
HKMS|MRE|Serena|KE|KE-33|Mara Serena Lodge Airstrip|-1.405|35.008|4|medium|1
HKMU||Makindu|KE|KE-17|Makindu Airport|-2.290|37.825|3|small|0
HKMY|OYL|Moyale|KE|KE-10|Moyale Airport|3.470|39.101|1|small|0
HKNI|NYE|Nyeri|KE|KE-19|Nyeri Airport|-0.364|36.978|5|small|0
HKNK|NUU|Nakuru|KE|KE-32|Nakuru Lanet Airport|-0.298|36.159|3|medium|0
HKNO||Narok|KE|KE-33|Narok Airport|-1.130|35.789|4|small|0
HKNW|WIL|Nairobi|KE|KE-47|Nairobi Wilson Airport|-1.322|36.815|6|medium|1
HKNY|NYK|Nanyuki|KE|KE-31|Laikipia Air Base|0.029|37.025|4|medium|0
HKRE||Nairobi|KE|KE-47|Moi Air Base|-1.277|36.862|6|medium|0
HKVO||Voi|KE|KE-06|Voi Airport|-3.368|38.532|3|small|0
HKWJ|WJR|Wajir|KE|KE-08|Wajir Airport|1.733|40.092|3|medium|1
HLGT|GHT|Ghat|LY|LY-GT|Ghat Airport|25.146|10.143|9|medium|0
HLKF|AKF|Kufra|LY|LY-KF|Kufra Airport|24.179|23.314|9|medium|1
HLLB|BEN|Benina|LY|LY-BA|Benina International Airport|32.097|20.270|1|large|1
HLLM|MJI|Tripoli|LY|LY-TB|Mitiga International Airport|32.892|13.288|6|large|1
HLLS|SEB|Sabha|LY|LY-SB|Sabha Airport|26.992|14.466|2|medium|1
HLTD|LTD|Ghadames|LY|LY-NL|Ghadames Airport|30.145|9.702|9|medium|1
HRYG|GYI|Gisenyi|RW|RW-04|Gisenyi Airport|-1.677|29.259|9|medium|0
HRYR|KGL|Kigali|RW|RW-01|Kigali International Airport|-1.969|30.140|1|large|1
HRZA|KME|Kamembe|RW|RW-04|Kamembe Airport|-2.462|28.908|4|medium|1
HSAT|ATB|Atbara|SD|SD-04|Atbara Airport|17.710|34.057|9|small|0
HSDN|DOG|Dongola|SD|SD-01|Dongola Airport|19.154|30.430|3|medium|1
HSDZ|RSS|Ad Damazin|SD|SD-24|Damazin Airport|11.786|34.337|9|small|0
HSFS|ELF|El Fasher|SD|SD-02|El Fasher Airport|13.615|25.325|3|medium|1
HSGN|EGN|Geneina|SD|SD-12|Geneina Airport|13.482|22.467|9|small|0
HSKA|KSL|Kassala|SD|SD-05|Kassala Airport|15.387|36.329|9|medium|1
HSLI|KDX|Kadugli|SD|SD-13|Kadugli Airport|11.138|29.701|9|small|0
HSNN|UYL|Nyala|SD|SD-11|Nyala Airport|12.053|24.956|1|medium|1
HSOB|EBD|El-Obeid|SD|SD-09|El-Obeid Airport|13.153|30.233|2|medium|1
HSPN|PZU|Port Sudan|SD|SD-26|Port Sudan New International Airport|19.435|37.234|2|large|1
HSRN||Renk|SS|SS-NU|Renk Airport|11.645|32.810|9|small|0
HSSK|KRT|Khartoum|SD|SD-03|Khartoum International Airport|15.589|32.553|0|large|1
HSSP||Port Sudan|SD|SD-26|Port Sudan Air Base|19.576|37.216|9|small|0
HSSW|WHF|Wadi Halfa|SD|SD-01|Wadi Halfa Airport|21.803|31.522|9|small|0
HTAR|ARK|Arusha|TZ|TZ-01|Arusha Airport|-3.368|36.633|5|medium|1
HTBU|BKZ|Bukoba|TZ|TZ-05|Bukoba Airport|-1.332|31.821|3|small|1
HTDA|DAR|Dar es Salaam|TZ|TZ-02|Julius Nyerere International Airport|-6.873|39.207|1|large|1
HTDO|DOD|Dodoma|TZ|TZ-03|Dodoma Airport|-6.171|35.756|3|medium|1
HTGW|MBI|Mbeya|TZ|TZ-14|Songwe Airport|-8.920|33.274|3|medium|1
HTIR|IRI|Nduli|TZ|TZ-04|Iringa Airport|-7.669|35.752|3|medium|0
HTKA|TKQ|Kigoma|TZ|TZ-08|Kigoma Airport|-4.886|29.671|3|small|1
HTKI|KIY|Kilwa Masoko|TZ|TZ-12|Kilwa Airport|-8.911|39.509|9|small|0
HTKJ|JRO|Arusha|TZ|TZ-01|Kilimanjaro International Airport|-3.427|37.074|2|large|1
HTMB|MBI|Mbeya|TZ|TZ-14|Mbeya Airport|-8.919|33.464|1|small|0
HTMG||Morogoro|TZ|TZ-16|Morogoro Airport|-6.797|37.653|3|small|0
HTMO||Mombo|TZ|TZ-25|Mombo Airport|-4.899|38.240|9|small|0
HTMP|NPY|Mpanda|TZ|TZ-20|Mpanda Airport|-6.355|31.084|3|small|0
HTMS|QSI|Moshi|TZ|TZ-09|Moshi Airport|-3.363|37.327|9|small|0
HTMT|MYW|Mtwara|TZ|TZ-17|Mtwara Airport|-10.336|40.182|2|medium|1
HTMU|MUZ|Musoma|TZ|TZ-13|Musoma Airport|-1.503|33.802|3|small|1
HTMW|MWZ|Mwanza|TZ|TZ-18|Mwanza International Airport|-2.447|32.936|3|large|1
HTNA|NCH|Nachingwea|TZ|TZ-12|Nachingwea Airport|-10.357|38.779|9|small|0
HTPE|PMA|Chake Chake|TZ|TZ-25|Pemba Airport|-5.257|39.811|9|medium|0
HTSE||Same|TZ|TZ-09|Same Airport|-4.054|37.789|9|small|0
HTSO|SGX|Songea|TZ|TZ-21|Songea Airport|-10.683|35.583|3|small|0
HTSU|SUT|Sumbawanga|TZ|TZ-20|Sumbawanga Airport|-7.949|31.610|2|small|0
HTSY|SHY|Shinyanga|TZ|TZ-22|Shinyanga Airport|-3.609|33.504|3|small|1
HTTB|TBO|Tabora|TZ|TZ-24|Tabora Airport|-5.076|32.833|2|small|1
HTTG|TGT|Tanga|TZ|TZ-25|Tanga Airport|-5.092|39.071|3|medium|1
HTZA|ZNZ|Zanzibar|TZ|TZ-07|Abeid Amani Karume International Airport|-6.222|39.225|4|large|1
HUAR|RUA|Arua|UG|UG-N|Arua Airport|3.049|30.912|9|medium|1
HUEN|EBB|Entebbe|UG|UG-C|Entebbe International Airport|0.042|32.444|2|large|1
HUFP||Fort Portal|UG|UG-W|Fort Portal Airport|0.706|30.249|9|small|0
HUGU|ULU|Gulu|UG|UG-N|Gulu Airport|2.806|32.272|9|medium|1
HUJI|JIN|Jinja|UG|UG-E|Jinja Airport|0.453|33.194|4|small|0
HUKB|||UG|UG-W|Kabale Airport|-1.222|29.957|9|small|0
HUKS|KSE|Kasese|UG|UG-W|Kasese Airport|0.183|30.100|3|small|0
HULI||Lira|UG|UG-N|Lira Airport|2.248|32.910|4|small|0
HUMA|MBQ|Mbarara|UG|UG-W|Mbarara Airport|-0.555|30.599|9|small|0
HUMI|KCU|Masindi|UG|UG-W|Masindi Airport|1.758|31.737|3|small|0
HUMO||Moroto|UG|UG-N|Moroto Airport|2.505|34.595|9|small|0
HUSO|SRT|Soroti|UG|UG-E|Soroti Airport|1.728|33.623|3|medium|1
HUTO|TRY|Tororo|UG|UG-E|Tororo Airport|0.683|34.167|9|small|0
K00U||Hardin|US|US-MT|Big Horn County Airport|45.744|-107.660|4|small|0
K01M||Belmont|US|US-MS|Tishomingo County Airport|34.491|-88.201|4|small|0
K04V||Saguache|US|US-CO|Saguache Municipal Airport|38.099|-106.174|5|small|0
K04W||Hinckley|US|US-MN|Field of Dreams Airport|46.023|-92.895|6|small|0
K06D||Rolla|US|US-ND|Rolla Municipal Airport|48.884|-99.621|4|small|0
K08D||Stanley|US|US-ND|Stanley Municipal Airport|48.301|-102.406|5|small|0
K0E0||Moriarty|US|US-NM|Moriarty Municipal Airport|34.975|-106.003|5|small|0
K0F2||Bowie|US|US-TX|Bowie Municipal Airport|33.602|-97.776|5|small|0
K0J4||Florala|US|US-AL|Florala Municipal Airport|31.043|-86.312|5|small|0
K0R0||Columbia|US|US-MS|Columbia-Marion County Airport|31.297|-89.813|5|small|0
K0R4||Vidalia|US|US-LA|Concordia Parish Airport|31.562|-91.507|6|small|0
K0V4||Gladys|US|US-VA|Brookneal/Campbell County Airport|37.142|-79.016|6|small|0
K0VG||Jonesville|US|US-VA|Lee County Airport|36.654|-83.218|5|small|0
K0W3||Churchville|US|US-MD|Harford County Airport|39.567|-76.202|5|small|0
K10G||Millersburg|US|US-OH|Holmes County Airport|40.537|-81.954|5|small|0
K10U||Owyhee|US|US-NV|Owyhee Airport|41.954|-116.182|3|small|0
K11R||Brenham|US|US-TX|Brenham Municipal Airport|30.219|-96.374|4|small|0
K12N||Andover|US|US-NJ|Aeroflex-Andover Airport|41.009|-74.738|4|small|0
K13K||Eureka|US|US-KS|Eureka Municipal Airport|37.852|-96.292|5|small|0
K14Y||Long Prairie|US|US-MN|Todd Field|45.899|-94.874|5|small|0
K15M||Iuka|US|US-MS|Iuka Airport|34.772|-88.166|5|small|0
K16J||Dawson|US|US-GA|Dawson Municipal Airport|31.743|-84.419|5|small|0
K17J||Donalsonville|US|US-GA|Donalsonville Municipal Airport|31.007|-84.878|6|small|0
K18A||Canon|US|US-GA|Franklin County Airport|34.340|-83.133|5|small|0
K19S||Sublette|US|US-KS|Sublette Municipal Airport|37.497|-100.834|5|small|0
K1A5||Franklin|US|US-NC|Macon County Airport|35.223|-83.419|5|small|0
K1A6||Middlesboro|US|US-KY|Middlesboro-Bell County Airport|36.610|-83.737|4|small|0
K1A9||Prattville|US|US-AL|Prattville - Grouby Field|32.439|-86.513|6|small|0
K1D1||Milbank|US|US-SD|Milbank Municipal Airport|45.230|-96.566|7|small|0
K1F0|AHD|Ardmore|US|US-OK|Ardmore Downtown Executive Airport|34.147|-97.123|3|small|0
K1H2||Effingham|US|US-IL|Effingham County Memorial Airport|39.070|-88.534|5|small|0
K1M4||Haleyville|US|US-AL|Posey Field|34.280|-87.600|5|small|0
K1M5||Portland|US|US-TN|Portland Municipal Airport|36.593|-86.477|5|small|0
K1P1||Plymouth|US|US-NH|Plymouth Municipal Airport|43.778|-71.754|5|small|0
K1R7||Brookhaven|US|US-MS|Brookhaven-Lincoln County Airport|31.606|-90.409|4|small|0
K1R8||Bay Minette|US|US-AL|Bay Minette Municipal Airport|30.870|-87.819|5|small|0
K1S3||Forsyth|US|US-MT|Tillitt Field|46.271|-106.624|5|small|0
K1S5||Sunnyside|US|US-WA|Sunnyside Municipal Airport|46.327|-119.970|5|small|0
K1U7||Paris|US|US-ID|Bear Lake County Airport|42.247|-111.338|4|small|0
K1V6|CNE|Penrose|US|US-CO|Fremont County Airport|38.430|-105.109|5|small|0
K20U||Beach|US|US-ND|Beach Airport|46.925|-103.982|5|small|0
K20V||Kremmling|US|US-CO|McElroy Airfield|40.053|-106.369|5|small|0
K21D||St Paul|US|US-MN|Lake Elmo Airport|44.998|-92.856|6|small|0
K22N||Lehighton|US|US-PA|Jake Arner Memorial Airport|40.810|-75.761|5|small|0
K24A||Sylva|US|US-NC|Jackson County Airport|35.317|-83.210|6|small|0
K24J||Live Oak|US|US-FL|Suwannee County Airport|30.300|-83.025|4|small|0
K27K||Georgetown|US|US-KY|Georgetown-Scott County Regional Airport|38.234|-84.435|5|small|0
K28J||Palatka|US|US-FL|Palatka Municipal - Lt. Kay Larkin Field|29.659|-81.689|5|small|0
K2A0||Dayton|US|US-TN|Mark Anton Airport|35.486|-84.931|5|small|0
K2C8||Cavalier|US|US-ND|Cavalier Municipal Airport|48.784|-97.632|4|small|0
K2D5||Oakes|US|US-ND|Oakes Municipal Airport|46.174|-98.080|5|small|0
K2G2||Steubenville|US|US-OH|Jefferson County Airpark|40.359|-80.700|6|small|0
K2G4|ODM|Accident|US|US-MD|Garrett County Airport|39.581|-79.336|5|small|0
K2G9||Somerset|US|US-PA|Somerset County Airport|40.039|-79.015|5|small|0
K2IS||Clewiston|US|US-FL|Airglades Airport|26.735|-81.051|5|small|0
K2J3||Louisville|US|US-GA|Louisville Municipal Airport|32.986|-82.386|5|small|0
K2J5||Millen|US|US-GA|Millen Airport|32.894|-81.965|5|small|0
K2M2||Lawrenceburg|US|US-TN|Lawrenceburg Lawrence County Airport|35.234|-87.258|6|small|0
K2M8||Millington|US|US-TN|Charles W. Baker Airport|35.279|-89.932|6|small|0
K2R2||Indianapolis|US|US-IN|Hendricks County Gordon Graham Field|39.748|-86.474|6|small|0
K2R9||Kenedy|US|US-TX|Kenedy Regional Airport|28.825|-97.866|5|small|0
K2V6||Yuma|US|US-CO|Yuma Municipal Airport|40.104|-102.713|4|small|0
K2W6|LTW|California|US|US-MD|St. Mary's County Regional Airport|38.315|-76.550|6|small|0
K33N||Dover/Cheswold|US|US-DE|Delaware Airpark|39.219|-75.600|6|small|0
K33V||Walden|US|US-CO|Walden Jackson County Airport|40.750|-106.271|4|small|0
K35A|USC|Union|US|US-SC|Union County, Troy Shelton Field|34.687|-81.641|5|small|0
K36K||Lakin|US|US-KS|Kearny County Airport|37.970|-101.255|5|small|0
K38S||Deer Lodge|US|US-MT|Deer Lodge City County Airport|46.388|-112.766|4|small|0
K3AU||Augusta|US|US-KS|Augusta Municipal Airport|37.672|-97.078|6|small|0
K3D2||Fish Creek|US|US-WI|Ephraim-Gibraltar Airport|45.135|-87.186|5|small|0
K3F3||Mansfield|US|US-LA|C E 'Rusty' Williams Airport|32.074|-93.766|5|small|0
K3J1||Ridgeland|US|US-SC|Ridgeland-Claude Dean Airport|32.493|-80.992|6|small|0
K3K3||Syracuse|US|US-KS|Syracuse Hamilton County Municipal Airport|37.997|-101.748|4|small|0
K3K7||Leoti|US|US-KS|Mark Hoard Memorial Airport|38.457|-101.353|5|small|0
K3K8||Coldwater|US|US-KS|Comanche County Airport|37.228|-99.331|4|small|0
K3LF||Litchfield|US|US-IL|Litchfield Municipal Airport|39.162|-89.675|5|small|0
K3M7||Lafayette|US|US-TN|Lafayette Municipal Airport|36.518|-86.058|6|small|0
K3R7||Jennings|US|US-LA|Jennings Airport|30.243|-92.673|4|small|0
K3S8|GTP|Grants Pass|US|US-OR|Grants Pass Airport|42.510|-123.388|4|small|0
K3T5||La Grange|US|US-TX|Fayette Regional Air Center Airport|29.908|-96.950|4|small|0
K3U3||Anaconda|US|US-MT|Bowman Field|46.153|-112.868|5|small|0
K40U||Manila|US|US-UT|Manila Airport|40.986|-109.678|4|small|0
K42A||Melbourne|US|US-AR|Melbourne Municipal John E Miller Field|36.071|-91.830|5|small|0
K42J||Keystone Heights|US|US-FL|Keystone Heights Airport|29.845|-82.048|5|small|0
K46D||Carrington|US|US-ND|Carrington Municipal Airport|47.451|-99.151|5|small|0
K48A||Cochran|US|US-GA|Cochran Airport|32.399|-83.276|6|small|0
K48I||Sutton|US|US-WV|Braxton County Airport|38.687|-80.652|4|small|0
K49A||Ellijay|US|US-GA|Gilmer County Airport|34.628|-84.525|4|small|0
K49B||Sturgis|US|US-SD|Sturgis Municipal Airport|44.418|-103.375|5|small|0
K4A6||Scottsboro|US|US-AL|Scottsboro Municipal Word Field|34.689|-86.006|5|small|0
K4A9||Fort Payne|US|US-AL|Isbell Field|34.474|-85.721|5|small|0
K4B8||Plainville|US|US-CT|Robertson Field|41.690|-72.865|6|small|0
K4F2||Carthage|US|US-TX|Panola County Sharpe Field|32.176|-94.299|5|small|0
K4I3||Mount Vernon|US|US-OH|Knox County Airport|40.329|-82.524|5|small|0
K4M3||Carlisle|US|US-AR|Carlisle Municipal Airport|34.808|-91.712|6|small|0
K4O4||Idabel|US|US-OK|McCurtain County Regional Airport|33.909|-94.859|5|small|0
K4S1|GOL|Gold Beach|US|US-OR|Gold Beach Municipal Airport|42.413|-124.424|4|small|0
K4S2||Hood River|US|US-OR|Ken Jernstedt Airfield|45.673|-121.536|5|small|0
K4U6||Circle|US|US-MT|Circle Town County Airport|47.419|-105.562|4|small|0
K4V0||Rangely|US|US-CO|Rangely Airport|40.094|-108.763|4|small|0
K4V1||Walsenburg|US|US-CO|Spanish Peaks Airfield|37.697|-104.784|4|small|0
K54J||Defuniak Springs|US|US-FL|Defuniak Springs Airport|30.731|-86.152|5|small|0
K57C||East Troy|US|US-WI|East Troy Municipal Airport|42.797|-88.373|6|small|0
K5A9||Woodbury|US|US-GA|Roosevelt Memorial Airport|32.938|-84.696|6|small|0
K5C1||Boerne|US|US-TX|Boerne Stage Field|29.724|-98.695|5|small|0
K5H4||Harvey|US|US-ND|Harvey Municipal Airport|47.791|-99.932|4|small|0
K5R8||De Quincy|US|US-LA|De Quincy Industrial Airpark|30.441|-93.474|5|small|0
K5T9|EGP|Eagle Pass|US|US-TX|Maverick County Memorial International Airport|28.860|-100.517|4|small|0
K60R||Navasota|US|US-TX|Navasota Municipal Airport|30.372|-96.113|5|small|0
K65S||Bonners Ferry|US|US-ID|Boundary County Airport|48.726|-116.295|5|small|0
K66R||Columbus|US|US-TX|Robert R Wells Jr Airport|29.641|-96.516|5|small|0
K6A1||Butler|US|US-GA|Butler Municipal Airport|32.569|-84.245|5|small|0
K6A2||Griffin|US|US-GA|Griffin Spalding County Airport|33.227|-84.275|5|small|0
K6B0||Middlebury|US|US-VT|Middlebury State Airport|43.986|-73.096|5|small|0
K6B9||Skaneateles|US|US-NY|Skaneateles Aero Drome|42.914|-76.441|5|small|0
K6E5||De Smet|US|US-SD|Wilder Airport|44.433|-97.558|5|small|0
K6I2||Springfield|US|US-KY|Lebanon Springfield Airport - George Hoerter Field|37.633|-85.242|5|small|0
K6R3||Cleveland|US|US-TX|Cleveland Municipal Airport|30.356|-95.008|4|small|0
K6R6||Dryden|US|US-TX|Terrell County Airport|30.046|-102.213|3|small|0
K6S0||Big Timber|US|US-MT|Big Timber Airport|45.807|-109.979|5|small|0
K6S2|FMU|Florence|US|US-OR|Florence Municipal Airport|43.983|-124.111|4|small|0
K6S8||Laurel|US|US-MT|Laurel Municipal Airport|45.703|-108.761|6|small|0
K74V|ROL|Roosevelt|US|US-UT|Roosevelt Municipal Airport|40.278|-110.051|4|small|0
K77S||Creswell|US|US-OR|Hobby Field|43.931|-123.007|6|small|0
K79J||Andalusia/Opp|US|US-AL|South Alabama Regional At Bill Benton Field Airport|31.309|-86.394|4|medium|0
K79S||Fort Benton|US|US-MT|Fort Benton Airport|47.845|-110.636|4|small|0
K7L2||Linton|US|US-ND|Linton Municipal Airport|46.218|-100.245|4|small|0
K7N0||New Orleans|US|US-LA|New Orleans Downtown Heliport|29.953|-90.083|6|heliport|0
K7S0||Ronan|US|US-MT|Ronan Airport|47.567|-114.101|4|small|0
K7S1||Fairfax|US|US-SC|7 Oaks Flight Park|32.999|-81.208|5|small|0
K7S6||White Sulphur Springs|US|US-MT|White Sulphur Springs Airport|46.504|-110.913|4|small|0
K7W6||Engelhard|US|US-NC|Hyde County Airport|35.562|-75.955|6|small|0
K81R||San Saba|US|US-TX|San Saba County Municipal Airport|31.235|-98.717|5|small|0
K82C||New Lisbon|US|US-WI|Mauston New Lisbon Union Airport|43.839|-90.138|6|small|0
K8A1||Guntersville|US|US-AL|Guntersville Municipal Joe Starnes Field|34.403|-86.264|6|small|0
K8A3||Livingston|US|US-TN|Livingston Municipal Airport|36.412|-85.312|5|small|0
K8B0||Rangeley|US|US-ME|Steven A. Bean Municipal Airport|44.992|-70.665|5|small|0
K8D3||Sisseton|US|US-SD|Sisseton Municipal Airport|45.670|-96.994|4|small|0
K8T6||George West|US|US-TX|Live Oak County Airport|28.363|-98.117|5|small|0
K8V7||Springfield|US|US-CO|Springfield Municipal Airport|37.459|-102.618|4|small|0
K8W2||New Market|US|US-VA|New Market Airport|38.656|-78.709|6|small|0
K96D||Walhalla|US|US-ND|Walhalla Municipal Airport|48.941|-97.903|6|small|0
K9A5||Lafayette|US|US-GA|Barwick Lafayette Airport|34.689|-85.290|5|small|0
K9D7||Cando|US|US-ND|Cando Municipal Airport|48.480|-99.236|5|small|0
K9K7||Ellsworth|US|US-KS|Ellsworth Municipal Airport|38.752|-98.229|5|small|0
K9L2||Edwards|US|US-CA|Edwards Af Aux North Base Airport|34.991|-117.863|6|small|0
K9S5||Three Forks|US|US-MT|Three Forks Airport|45.878|-111.569|6|small|0
K9S9||Lexington|US|US-OR|Lexington Airport|45.454|-119.690|6|small|0
K9V9||Chamberlain|US|US-SD|Chamberlain Municipal Airport|43.766|-99.321|4|small|0
K9Y1||Killdeer|US|US-ND|Weydahl Field|47.393|-102.771|4|small|0
KA08||Marion|US|US-AL|Vaiden Field|32.512|-87.386|5|small|0
KA39||Maricopa|US|US-AZ|Ak-Chin Regional Airport|32.991|-111.919|6|small|0
KAAA||Lincoln|US|US-IL|Logan County Airport|40.159|-89.335|5|small|0
KAAF|AAF|Apalachicola|US|US-FL|Apalachicola Regional Airport|29.728|-85.027|4|small|0
KAAO||Wichita|US|US-KS|Colonel James Jabara Airport|37.748|-97.221|7|small|0
KAAS||Campbellsville|US|US-KY|Taylor County Airport|37.358|-85.309|5|small|0
KAAT||Alturas|US|US-CA|Alturas Municipal Airport|41.483|-120.566|4|small|0
KABE|ABE|Allentown/Bethlehem|US|US-PA|Lehigh Valley International Airport|40.652|-75.443|3|medium|1
KABI|ABI|Abilene|US|US-TX|Abilene Regional Airport|32.411|-99.682|2|medium|1
KABQ|ABQ|Albuquerque|US|US-NM|Albuquerque International Sunport|35.040|-106.609|1|large|1
KABR|ABR|Aberdeen|US|US-SD|Aberdeen Regional Airport|45.449|-98.422|3|medium|1
KABY|ABY|Albany|US|US-GA|Southwest Georgia Regional Airport|31.533|-84.196|3|medium|1
KACB|ACB|Bellaire|US|US-MI|Antrim County Airport|44.989|-85.198|6|small|0
KACJ||Americus|US|US-GA|Jimmy Carter Regional Airport|32.111|-84.189|5|small|0
KACK|ACK|Nantucket|US|US-MA|Nantucket Memorial Airport|41.253|-70.060|3|medium|1
KACP||Oakdale|US|US-LA|Allen Parish Airport|30.750|-92.688|4|small|0
KACQ||Waseca|US|US-MN|Waseca Municipal Airport|44.074|-93.553|6|small|0
KACT|ACT|Waco|US|US-TX|Waco Regional Airport|31.611|-97.230|3|medium|1
KACV|ACV|Arcata/Eureka|US|US-CA|California Redwood Coast-Humboldt County Airport|40.978|-124.109|1|medium|1
KACY|ACY|Atlantic City|US|US-NJ|Atlantic City International Airport|39.456|-74.578|3|medium|1
KADC||Wadena|US|US-MN|Wadena Municipal Airport|46.450|-95.211|4|small|0
KADF||Arkadelphia|US|US-AR|Dexter B Florence Memorial Field|34.100|-93.066|5|small|0
KADG|ADG|Adrian|US|US-MI|Lenawee County Airport|41.866|-84.078|5|small|0
KADH|ADT|Ada|US|US-OK|Ada Regional Airport|34.805|-96.672|5|medium|0
KADM|ADM|Ardmore|US|US-OK|Ardmore Municipal Airport|34.303|-97.020|6|small|0
KADS|ADS|Dallas|US|US-TX|Addison Airport|32.969|-96.836|6|small|0
KADT||Atwood|US|US-KS|Atwood-Rawlins City-County Airport|39.841|-101.043|5|small|0
KADU||Audubon|US|US-IA|Audubon County Airport|41.701|-94.921|5|small|0
KADW|ADW|Camp Springs|US|US-MD|Joint Base Andrews|38.811|-76.867|6|medium|0
KAEG||Albuquerque|US|US-NM|Double Eagle II Airport|35.145|-106.795|6|medium|0
KAEJ||Buena Vista|US|US-CO|Central Colorado Regional Airport|38.813|-106.120|5|small|0
KAEL|AEL|Albert Lea|US|US-MN|Albert Lea Municipal Airport|43.681|-93.367|4|small|0
KAEX|AEX|Alexandria|US|US-LA|Alexandria International Airport|31.326|-92.547|6|medium|1
KAFF|AFF|Colorado Springs|US|US-CO|USAF Academy Airfield|38.972|-104.821|6|small|0
KAFJ|WSG|Washington|US|US-PA|Washington County Airport|40.137|-80.290|5|small|0
KAFK||Nebraska City|US|US-NE|Nebraska City Municipal Airport|40.607|-95.866|4|small|0
KAFN|AFN|Jaffrey|US|US-NH|Jaffrey Airfield Silver Ranch Airport|42.805|-72.003|6|small|0
KAFO|AFO|Afton|US|US-WY|Afton Municipal Airport|42.711|-110.942|5|small|0
KAFP||Wadesboro|US|US-NC|Anson County Airport - Jeff Cloud Field|35.021|-80.077|5|small|0
KAFW|AFW|Fort Worth|US|US-TX|Perot Field/Fort Worth Alliance Airport|32.990|-97.319|6|medium|0
KAGC|AGC|Pittsburgh|US|US-PA|Allegheny County Airport|40.354|-79.930|5|medium|0
KAGO|AGO|Magnolia|US|US-AR|Magnolia Municipal Airport / Ralph C Weiser Field|33.228|-93.217|5|small|0
KAGS|AGS|Augusta|US|US-GA|Augusta Regional At Bush Field|33.370|-81.965|3|medium|1
KAGZ||Wagner|US|US-SD|Wagner Municipal Airport|43.065|-98.297|9|small|0
KAHN|AHN|Athens|US|US-GA|Athens Ben Epps Airport|33.949|-83.326|3|medium|0
KAHQ||Wahoo|US|US-NE|Wahoo Municipal Airport|41.241|-96.594|5|small|0
KAIA|AIA|Alliance|US|US-NE|Alliance Municipal Airport|42.053|-102.804|4|medium|1
KAIB||Nucla|US|US-CO|Hopkins Field|38.239|-108.563|4|small|0
KAID|AID|Anderson|US|US-IN|Anderson Municipal Darlington Field|40.109|-85.613|5|small|0
KAIG||Antigo|US|US-WI|Langlade County Airport|45.154|-89.111|5|small|0
KAIK|AIK|Aiken|US|US-SC|Aiken Regional Airport|33.649|-81.685|4|small|0
KAIO|AIO|Atlantic|US|US-IA|Atlantic Municipal Airport|41.407|-95.047|4|small|0
KAIT||Aitkin|US|US-MN|Aitkin Municipal Airport Steve Kurtz Field|46.548|-93.677|5|small|0
KAIZ|AIZ|Kaiser Lake Ozark|US|US-MO|Lee C Fine Memorial Airport|38.096|-92.549|4|small|0
KAJG||Mount Carmel|US|US-IL|Mount Carmel Municipal Airport|38.606|-87.727|4|small|0
KAJO||Corona|US|US-CA|Corona Municipal Airport|33.898|-117.602|5|small|0
KAJR||Cornelia|US|US-GA|Habersham County Airport|34.500|-83.557|5|small|0
KAJZ||Delta|US|US-CO|Blake Field|38.786|-108.064|5|small|0
KAKH||Gastonia|US|US-NC|Gastonia Municipal Airport|35.203|-81.150|6|small|0
KAKO|AKO|Akron|US|US-CO|Colorado Plains Regional Airport|40.176|-103.222|3|small|0
KAKQ||Wakefield|US|US-VA|Wakefield Municipal Airport|36.987|-77.001|4|small|0
KAKR|AKC|Akron|US|US-OH|Akron Fulton International Airport|41.037|-81.468|6|medium|0
KALB|ALB|Albany|US|US-NY|Albany International Airport|42.748|-73.802|2|large|1
KALI|ALI|Alice|US|US-TX|Alice International Airport|27.741|-98.027|4|medium|0
KALM|ALM|Alamogordo|US|US-NM|Alamogordo White Sands Regional Airport|32.838|-105.993|3|medium|0
KALN|ALN|Alton/St Louis|US|US-IL|St Louis Regional Airport|38.890|-90.046|5|medium|0
KALO|ALO|Waterloo|US|US-IA|Waterloo Regional Airport|42.557|-92.400|3|medium|1
KALS|ALS|Alamosa|US|US-CO|San Luis Valley Regional Airport/Bergman Field|37.435|-105.867|3|medium|1
KALW|ALW|Walla Walla|US|US-WA|Walla Walla Regional Airport|46.095|-118.288|4|medium|1
KALX|ALX|Alexander City|US|US-AL|Thomas C Russell Field|32.915|-85.963|4|small|0
KAMA|AMA|Amarillo|US|US-TX|Rick Husband Amarillo International Airport|35.218|-101.706|2|medium|1
KAMG||Alma|US|US-GA|Bacon County Airport|31.536|-82.507|3|small|0
KAMN|AMN|Alma|US|US-MI|Gratiot Community Airport|43.322|-84.688|4|small|0
KAMW|AMW|Ames|US|US-IA|Ames Municipal Airport|41.992|-93.622|4|small|0
KANB|ANB|Anniston|US|US-AL|Anniston Regional Airport|33.588|-85.858|4|medium|0
KAND|AND|Anderson|US|US-SC|Anderson Regional Airport|34.495|-82.709|3|medium|0
KANE||Minneapolis|US|US-MN|Anoka County-Blaine (Janes Field) Airport|45.145|-93.211|6|small|0
KANJ||Sault Ste Marie|US|US-MI|Sault Ste Marie Municipal Airport Sanderson Field|46.479|-84.368|1|small|0
KANK|SLT|Salida|US|US-CO|Salida Airport - Harriet Alexander Field|38.538|-106.049|4|small|0
KANQ|ANQ|Angola|US|US-IN|Tri State Steuben County Airport|41.640|-85.084|4|small|0
KANW|ANW|Ainsworth|US|US-NE|Ainsworth Regional Airport|42.579|-99.993|5|small|0
KAOH|AOH|Lima|US|US-OH|Lima Allen County Airport|40.707|-84.027|4|small|0
KAOO|AOO|Altoona|US|US-PA|Altoona Blair County Airport|40.296|-78.320|4|medium|1
KAPA|APA|Denver|US|US-CO|Centennial Airport|39.570|-104.849|5|medium|0
KAPC|APC|Napa|US|US-CA|Napa County Airport|38.213|-122.281|5|small|0
KAPF|APF|Naples|US|US-FL|Naples Municipal Airport|26.153|-81.775|4|medium|1
KAPG|APG|Aberdeen|US|US-MD|Phillips Army Air Field|39.466|-76.169|6|medium|0
KAPN|APN|Alpena|US|US-MI|Alpena County Regional Airport|45.078|-83.560|2|medium|1
KAPS||Reserve|US|US-LA|Port of South Louisiana Executive Regional Airport|30.087|-90.583|5|small|0
KAPV|APV|Apple Valley|US|US-CA|Apple Valley Airport|34.575|-117.186|9|small|0
KAPY||Zapata|US|US-TX|Zapata County Airport|26.969|-99.249|4|small|0
KAQO||Llano|US|US-TX|Llano Municipal Airport|30.784|-98.662|5|small|0
KAQP||Appleton|US|US-MN|Appleton Municipal Airport|45.228|-96.006|4|small|0
KAQR||Atoka|US|US-OK|Atoka Municipal Airport|34.398|-96.148|4|small|0
KAQW||North Adams|US|US-MA|Harriman and West Airport|42.696|-73.170|5|small|0
KAQX||Allendale|US|US-SC|Allendale County Airport|32.995|-81.270|5|small|0
KARA|ARA|New Iberia|US|US-LA|Acadiana Regional Airport|30.038|-91.884|5|medium|0
KARB|ARB|Ann Arbor|US|US-MI|Ann Arbor Municipal Airport|42.223|-83.746|5|small|0
KARG|ARG|Walnut Ridge|US|US-AR|Walnut Ridge Regional Airport|36.125|-90.925|4|small|0
KARM|WHT|Wharton|US|US-TX|Wharton Regional Airport|29.254|-96.154|5|small|0
KARR|AUZ|Chicago/Aurora|US|US-IL|Aurora Municipal Airport|41.772|-88.476|5|small|0
KART|ART|Watertown|US|US-NY|Watertown International Airport|43.992|-76.022|3|medium|1
KARV|ARV|Woodruff|US|US-WI|Lakeland Airport Noble F Lee Memorial Field|45.928|-89.731|5|small|0
KARW|BFT|Beaufort|US|US-SC|Beaufort Executive Airport|32.412|-80.634|6|small|0
KASD||Slidell|US|US-LA|Slidell Airport|30.345|-89.821|4|small|0
KASE|ASE|Aspen|US|US-CO|Aspen-Pitkin County Airport (Sardy Field)|39.223|-106.869|4|medium|1
KASG|SPZ|Springdale|US|US-AR|Springdale Municipal Airport|36.176|-94.119|6|small|0
KASH|ASH|Nashua|US|US-NH|Nashua Airport / Boire Field|42.782|-71.515|4|small|0
KASJ||Aulander|US|US-NC|Tri-County Airport at Henry Joyner Field|36.298|-77.171|5|small|0
KASL|ASL|Marshall|US|US-TX|Harrison County Airport|32.521|-94.308|5|small|0
KASN|ASN|Talladega|US|US-AL|Talladega Municipal Airport|33.570|-86.051|6|small|0
KAST|AST|Astoria|US|US-OR|Astoria Regional Airport|46.158|-123.879|3|medium|0
KASW||Warsaw|US|US-IN|Warsaw Municipal Airport|41.275|-85.840|5|small|0
KASX|ASX|Ashland|US|US-WI|John F Kennedy Memorial Airport|46.549|-90.919|4|small|0
KATA||Atlanta|US|US-TX|Hall Miller Municipal Airport|33.102|-94.195|5|small|0
KATL|ATL|Atlanta|US|US-GA|Hartsfield Jackson Atlanta International Airport|33.637|-84.428|0|large|1
KATS|ATS|Artesia|US|US-NM|Artesia Municipal Airport|32.853|-104.468|5|small|0
KATW|ATW|Appleton|US|US-WI|Appleton International Airport|44.259|-88.519|5|medium|1
KATY|ATY|Watertown|US|US-SD|Watertown Regional Airport|44.914|-97.155|4|medium|1
KAUG|AUG|Augusta|US|US-ME|Augusta State Airport|44.321|-69.797|3|medium|1
KAUH||Aurora|US|US-NE|Aurora Municipal Al Potter Field|40.894|-97.995|6|small|0
KAUM|AUM|Austin|US|US-MN|Austin Municipal Airport|43.665|-92.933|5|small|0
KAUN|AUN|Auburn|US|US-CA|Auburn Municipal Airport|38.955|-121.082|5|small|0
KAUO|AUO|Auburn|US|US-AL|Auburn University Regional Airport|32.615|-85.434|4|small|0
KAUS|AUS|Austin|US|US-TX|Austin Bergstrom International Airport|30.198|-97.662|3|large|1
KAUW|AUW|Wausau|US|US-WI|Wausau Downtown Airport|44.926|-89.627|3|medium|0
KAVC||Brodnax|US|US-VA|Mecklenburg Brunswick Regional Airport|36.688|-78.054|3|small|0
KAVK||Alva|US|US-OK|Alva Regional Airport|36.773|-98.670|4|small|0
KAVL|AVL|Asheville|US|US-NC|Asheville Regional Airport|35.435|-82.542|3|medium|1
KAVP|AVP|Wilkes-Barre/Scranton|US|US-PA|Wilkes-Barre/Scranton International Airport|41.337|-75.724|3|medium|1
KAVQ|AVW|Marana|US|US-AZ|Marana Regional Airport|32.409|-111.216|5|small|0
KAVX|AVX|Avalon|US|US-CA|Catalina Airport|33.405|-118.416|5|small|0
KAWG||Washington|US|US-IA|Washington Municipal Airport|41.276|-91.673|4|small|0
KAWM|AWM|West Memphis|US|US-AR|West Memphis Municipal Airport|35.135|-90.234|6|small|0
KAWO||Arlington|US|US-WA|Arlington Municipal Airport|48.161|-122.158|5|medium|1
KAXA|AXG|Algona|US|US-IA|Algona Municipal Airport|43.078|-94.272|5|small|0
KAXH||Rosharon|US|US-TX|Houston Southwest Airport|29.506|-95.477|6|small|0
KAXN|AXN|Alexandria|US|US-MN|Chandler Field|45.866|-95.395|3|medium|0
KAXS|AXS|Altus|US|US-OK|Altus Quartz Mountain Regional Airport|34.698|-99.338|4|small|0
KAXV|AXV|Wapakoneta|US|US-OH|Neil Armstrong Airport|40.493|-84.299|5|small|0
KAXX|AXX|Angel Fire|US|US-NM|Angel Fire Airport|36.422|-105.290|6|small|0
KAYS|AYS|Waycross|US|US-GA|Waycross Ware County Airport|31.249|-82.396|5|small|0
KAZC||Colorado City|US|US-AZ|Colorado City Municipal Airport|36.959|-113.013|5|small|0
KAZE||Hazlehurst|US|US-GA|Hazlehurst Airport|31.885|-82.647|5|small|0
KAZO|AZO|Kalamazoo|US|US-MI|Kalamazoo/Battle Creek International Airport|42.232|-85.550|4|medium|1
KBAB|BAB|Beale Air Force Base|US|US-CA|Beale Air Force Base|39.136|-121.437|4|medium|0
KBAC||Valley City|US|US-ND|Barnes County Municipal Airport|46.941|-98.018|5|small|0
KBAD|BAD|Bossier City|US|US-LA|Barksdale Air Force Base|32.502|-93.663|6|medium|0
KBAF|BAF|Westfield|US|US-MA|Westfield-Barnes Regional Airport|42.158|-72.716|6|medium|0
KBAK|CLU|Columbus|US|US-IN|Columbus Municipal Airport|39.262|-85.896|4|medium|0
KBAM|BAM|Battle Mountain|US|US-NV|Battle Mountain Airport|40.599|-116.874|4|small|0
KBAX||Bad Axe|US|US-MI|Huron County Memorial Airport|43.780|-82.985|4|small|0
KBAZ||New Braunfels|US|US-TX|New Braunfels National Airport|29.704|-98.042|5|medium|0
KBBB|BBB|Benson|US|US-MN|Benson Municipal Airport|45.332|-95.651|5|small|0
KBBD|BBD|Brady|US|US-TX|Curtis Field|31.179|-99.325|4|medium|0
KBBG|BKG|Branson|US|US-MO|Branson Airport|36.532|-93.201|5|medium|1
KBBP|BTN|Bennettsville|US|US-SC|Marlboro County Jetport - H E Avent Field Airport|34.622|-79.734|5|small|0
KBBW|BBW|Broken Bow|US|US-NE|Broken Bow Municipal Airport|41.437|-99.642|3|small|0
KBCB|BCB|Blacksburg|US|US-VA|Virginia Tech Montgomery Executive Airport|37.208|-80.408|5|small|0
KBCE|BCE|Bryce Canyon|US|US-UT|Bryce Canyon Airport|37.706|-112.145|4|medium|0
KBCK||Black River Falls|US|US-WI|Black River Falls Area Airport|44.251|-90.855|5|small|0
KBCR||Bonifay|US|US-FL|Tri-County Airport|30.844|-85.602|5|small|0
KBCT|BCT|Boca Raton|US|US-FL|Boca Raton Airport|26.378|-80.108|5|medium|0
KBDE|BDE|Baudette|US|US-MN|Baudette International Airport|48.728|-94.612|4|medium|0
KBDG|BDG|Blanding|US|US-UT|Blanding Municipal Airport|37.583|-109.483|3|small|0
KBDH|ILL|Willmar|US|US-MN|Willmar Municipal Airport John L Rice Field (2006)|45.118|-95.132|4|small|0
KBDL|BDL|Hartford|US|US-CT|Bradley International Airport|41.939|-72.688|3|large|1
KBDN||Bend|US|US-OR|Bend Municipal Airport|44.095|-121.201|6|small|0
KBDR|BDR|Bridgeport|US|US-CT|Igor I Sikorsky Memorial Airport|41.164|-73.126|4|medium|0
KBDU|WBU|Boulder|US|US-CO|Boulder Municipal Airport|40.039|-105.226|6|small|0
KBEA||Beeville|US|US-TX|Beeville Municipal Airport|28.362|-97.791|4|small|0
KBEC|BEC|Wichita|US|US-KS|Beech Factory Airport|37.694|-97.215|7|small|0
KBED|BED|Bedford|US|US-MA|Laurence G Hanscom Field|42.470|-71.289|6|medium|1
KBEH|BEH|Benton Harbor|US|US-MI|Southwest Michigan Regional Airport|42.129|-86.428|4|small|0
KBFA||Boyne Falls|US|US-MI|Boyne Mountain Airport|45.166|-84.924|6|small|0
KBFD|BFD|Bradford|US|US-PA|Bradford Regional Airport|41.803|-78.640|3|medium|1
KBFF|BFF|Scottsbluff|US|US-NE|Western Neb. Rgnl/William B. Heilig Airport|41.874|-103.596|3|medium|1
KBFI|BFI|Seattle|US|US-WA|King County International Airport - Boeing Field|47.527|-122.300|6|medium|1
KBFL|BFL|Bakersfield|US|US-CA|Meadows Field|35.434|-119.057|2|medium|1
KBFM|BFM|Mobile|US|US-AL|Mobile Downtown Airport|30.627|-88.068|6|medium|0
KBFZ||Albertville|US|US-AL|Albertville Regional Airport/Thomas J Brumlik Field|34.229|-86.256|5|small|0
KBGD|BGD|Borger|US|US-TX|Hutchinson County Airport|35.701|-101.394|4|small|0
KBGE|BGE|Bainbridge|US|US-GA|Decatur County Industrial Air Park|30.972|-84.637|4|small|0
KBGF||Winchester|US|US-TN|Winchester Municipal Airport|35.178|-86.066|5|small|0
KBGM|BGM|Binghamton|US|US-NY|Greater Binghamton/Edwin A Link field|42.209|-75.980|3|medium|1
KBGR|BGR|Bangor|US|US-ME|Bangor International Airport|44.806|-68.827|2|medium|1
KBHB|BHB|Bar Harbor|US|US-ME|Hancock County-Bar Harbor Airport|44.450|-68.362|4|medium|1
KBHC||Baxley|US|US-GA|Baxley Municipal Airport|31.714|-82.394|5|small|0
KBHK||Baker|US|US-MT|Baker Municipal Airport|46.347|-104.258|4|small|0
KBHM|BHM|Birmingham|US|US-AL|Birmingham-Shuttlesworth International Airport|33.563|-86.751|2|large|1
KBID|BID|Block Island|US|US-RI|Block Island State Airport|41.168|-71.579|5|small|1
KBIE|BIE|Beatrice|US|US-NE|Beatrice Municipal Airport|40.301|-96.754|4|small|0
KBIF|BIF|Fort Bliss/El Paso|US|US-TX|Biggs Army Air Field (Fort Bliss)|31.850|-106.380|6|medium|0
KBIH|BIH|Bishop|US|US-CA|Eastern Sierra Regional Airport|37.373|-118.364|3|medium|1
KBIJ||Blakely|US|US-GA|Early County Airport|31.397|-84.895|5|small|0
KBIL|BIL|Billings|US|US-MT|Billings Logan International Airport|45.809|-108.541|2|medium|1
KBIS|BIS|Bismarck|US|US-ND|Bismarck Municipal Airport|46.773|-100.747|1|medium|1
KBIV||Holland|US|US-MI|West Michigan Regional Airport|42.743|-86.107|4|small|0
KBIX|BIX|Biloxi|US|US-MS|Keesler Air Force Base|30.410|-88.924|3|medium|0
KBJC|BJC|Denver|US|US-CO|Rocky Mountain Metropolitan Airport|39.909|-105.117|5|medium|0
KBJI|BJI|Bemidji|US|US-MN|Bemidji Regional Airport|47.509|-94.934|3|medium|0
KBJJ|BJJ|Wooster|US|US-OH|Wayne County Airport|40.875|-81.888|4|small|0
KBKD|BKD|Breckenridge|US|US-TX|Stephens County Airport|32.719|-98.891|4|small|0
KBKE|BKE|Baker City|US|US-OR|Baker City Municipal Airport|44.837|-117.809|3|medium|0
KBKF|BFK|Aurora|US|US-CO|Buckley Space Force Base|39.702|-104.752|6|medium|0
KBKL|BKL|Cleveland|US|US-OH|Burke Lakefront Airport|41.518|-81.683|6|medium|0
KBKN|BWL|Blackwell|US|US-OK|Blackwell Tonkawa Municipal Airport|36.745|-97.350|6|small|0
KBKS||Falfurrias|US|US-TX|Brooks County Airport|27.207|-98.121|5|small|0
KBKT|BKT|Blackstone|US|US-VA|Allen C Perkinson Blackstone Army Air Field|37.074|-77.957|6|small|0
KBKV||Brooksville|US|US-FL|Brooksville–Tampa Bay Regional Airport|28.469|-82.457|4|small|0
KBKW|BKW|Beaver|US|US-WV|Raleigh County Memorial Airport|37.787|-81.124|3|medium|1
KBKX|BKX|Brookings|US|US-SD|Brookings Regional Airport|44.305|-96.817|4|small|0
KBLF|BLF|Bluefield|US|US-WV|Mercer County Airport|37.296|-81.208|4|medium|0
KBLH|BLH|Blythe|US|US-CA|Blythe Airport|33.619|-114.717|2|medium|0
KBLI|BLI|Bellingham|US|US-WA|Bellingham International Airport|48.793|-122.538|3|medium|1
KBLM|BLM|Belmar/Farmingdale|US|US-NJ|Monmouth Executive Airport|40.187|-74.125|4|small|0
KBLU|BLU|Emigrant Gap|US|US-CA|Blue Canyon Nyack Airport|39.275|-120.710|4|small|0
KBLV|BLV|Belleville|US|US-IL|Scott AFB/Midamerica Airport|38.545|-89.835|5|medium|1
KBMC|BMC|Brigham City|US|US-UT|Brigham City Regional Airport|41.552|-112.062|5|small|0
KBMG|BMG|Bloomington|US|US-IN|Monroe County Airport|39.146|-86.617|4|medium|0
KBMI|BMI|Bloomington/Normal|US|US-IL|Central Illinois Regional Airport at Bloomington-Normal|40.477|-88.916|4|medium|1
KBML|BML|Berlin|US|US-NH|Berlin Regional Airport|44.575|-71.176|3|small|0
KBMQ||Burnet|US|US-TX|Burnet Municipal Airport/Kate Craddock Field|30.739|-98.239|5|small|0
KBMT|BMT|Beaumont|US|US-TX|Beaumont Municipal Airport|30.071|-94.216|6|small|0
KBNA|BNA|Nashville|US|US-TN|Nashville International Airport|36.124|-86.678|1|large|1
KBNL|BNL|Barnwell|US|US-SC|Barnwell Regional Airport|33.258|-81.388|5|small|0
KBNO|BNO|Burns|US|US-OR|Burns Municipal Airport|43.590|-118.955|2|medium|0
KBNW|BNW|Boone|US|US-IA|Boone Municipal Airport|42.050|-93.848|6|small|0
KBOI|BOI|Boise|US|US-ID|Boise Air Terminal/Gowen Field|43.564|-116.223|1|large|1
KBOK|BOK|Brookings|US|US-OR|Brookings Airport|42.075|-124.290|5|small|0
KBOS|BOS|Boston|US|US-MA|Boston Logan International Airport|42.362|-71.008|2|large|1
KBOW|BOW|Bartow|US|US-FL|Bartow Executive Airport|27.943|-81.783|6|small|0
KBPG|HCA|Big Spring|US|US-TX|Big Spring Mc Mahon-Wrinkle Airport|32.213|-101.522|4|small|0
KBPI|BPI|Big Piney|US|US-WY|Miley Memorial Field|42.585|-110.111|3|medium|0
KBPK|WMH|Mountain Home|US|US-AR|Ozark Regional Airport|36.369|-92.470|4|medium|0
KBPT|BPT|Beaumont/Port Arthur|US|US-TX|Jack Brooks Regional Airport|29.951|-94.021|3|medium|1
KBQK|BQK|Brunswick|US|US-GA|Brunswick Golden Isles Airport|31.259|-81.466|6|medium|1
KBQP||Bastrop|US|US-LA|Morehouse Memorial Airport|32.756|-91.881|5|small|0
KBRD|BRD|Brainerd|US|US-MN|Brainerd Lakes Regional Airport|46.403|-94.130|3|medium|1
KBRG||Belen|US|US-NM|Belen Regional Airport|34.645|-106.834|5|small|0
KBRL|BRL|Burlington|US|US-IA|Southeast Iowa Regional Airport|40.783|-91.126|4|medium|1
KBRO|BRO|Brownsville|US|US-TX|Brownsville South Padre Island International Airport|25.907|-97.425|1|medium|1
KBRY|BRY|Bardstown|US|US-KY|Samuels Field|37.814|-85.500|5|small|0
KBTA||Blair|US|US-NE|Blair Executive Airport|41.415|-96.109|6|small|0
KBTL|BTL|Battle Creek|US|US-MI|Battle Creek Executive Airport at Kellogg Field|42.307|-85.252|6|medium|0
KBTM|BTM|Butte|US|US-MT|Bert Mooney Airport|45.955|-112.497|4|medium|1
KBTN|TTO|Britton|US|US-SD|Britton Municipal Airport|45.815|-97.743|4|small|0
KBTP|BTP|Butler|US|US-PA|Pittsburgh/Butler Regional Airport|40.777|-79.950|5|small|0
KBTR|BTR|Baton Rouge|US|US-LA|Baton Rouge Metropolitan Airport|30.533|-91.150|3|medium|1
KBTV|BTV|Burlington|US|US-VT|Patrick Leahy Burlington International Airport|44.472|-73.153|2|medium|1
KBUF|BUF|Buffalo|US|US-NY|Buffalo Niagara International Airport|42.940|-78.732|1|large|1
KBUR|BUR|Burbank|US|US-CA|Hollywood Burbank/Bob Hope Airport|34.203|-118.358|5|large|1
KBUU||Burlington|US|US-WI|Burlington Municipal Airport|42.691|-88.305|5|small|0
KBUY||Burlington|US|US-NC|Burlington Alamance Regional Airport|36.049|-79.475|5|small|0
KBVI|BFP|Beaver Falls|US|US-PA|Beaver County Airport|40.772|-80.391|5|medium|0
KBVN||Albion|US|US-NE|Albion Municipal Airport/Ron Levander Field|41.729|-98.056|4|small|0
KBVO|BVO|Bartlesville|US|US-OK|Bartlesville Municipal Airport|36.763|-96.011|4|small|0
KBVS|MVW|Burlington|US|US-WA|Skagit Regional Airport|48.471|-122.421|6|small|0
KBVU|BLD|Boulder City|US|US-NV|Boulder City Municipal Airport|35.947|-114.859|5|medium|1
KBVX|BVX|Batesville|US|US-AR|Batesville Regional Airport|35.726|-91.647|3|small|0
KBVY|BVY|Beverly / Danvers|US|US-MA|Beverly Regional Airport|42.584|-70.916|5|medium|0
KBWD|BWD|Brownwood|US|US-TX|Brownwood Regional Airport|31.794|-98.956|3|small|0
KBWG|BWG|Bowling Green|US|US-KY|Bowling Green Warren County Regional Airport|36.965|-86.420|3|medium|0
KBWI|BWI|Baltimore|US|US-MD|Baltimore/Washington International Thurgood Marshall Airport|39.175|-76.668|3|large|1
KBWP|WAH|Wahpeton|US|US-ND|Harry Stern Airport|46.244|-96.607|5|small|0
KBWW|BWM|Bowman|US|US-ND|Bowman Regional Airport|46.166|-103.301|4|small|0
KBXA|BXA|Bogalusa|US|US-LA|George R Carr Memorial Air Field|30.814|-89.865|4|small|0
KBXK|BXK|Buckeye|US|US-AZ|Buckeye Municipal Airport|33.422|-112.686|6|small|0
KBXM|NHZ|Brunswick|US|US-ME|Brunswick Executive Airport|43.892|-69.939|4|medium|0
KBYG|BYG|Buffalo|US|US-WY|Johnson County Airport|44.381|-106.722|5|small|0
KBYH|BYH|Blytheville|US|US-AR|Arkansas International Airport|35.964|-89.944|7|medium|0
KBYI|BYI|Burley|US|US-ID|Burley Municipal Airport|42.543|-113.772|4|medium|0
KBYL||Williamsburg|US|US-KY|Williamsburg Whitley County Airport|36.795|-84.200|5|small|0
KBYS|BYS|Fort Irwin/Barstow|US|US-CA|Bicycle Lake Army Air Field|35.280|-116.630|4|medium|0
KBYY|BBC|Bay City|US|US-TX|Bay City Regional Airport|28.973|-95.864|5|small|0
KBZN|BZN|Bozeman|US|US-MT|Bozeman Yellowstone International Airport|45.779|-111.154|3|medium|1
KC09||Morris|US|US-IL|Morris Municipal Airport James R. Washburn field|41.425|-88.419|5|small|0
KC24||Creede|US|US-CO|Mineral County Memorial Airport|37.822|-106.930|4|small|0
KC29||Middleton|US|US-WI|Middleton Municipal Morey Field|43.114|-89.532|7|small|0
KC35||Reedsburg|US|US-WI|Reedsburg Municipal Airport|43.526|-89.983|6|small|0
KC62||Kendallville|US|US-IN|Kendallville Municipal Airport|41.473|-85.261|5|small|0
KC65|PLY|Plymouth|US|US-IN|Plymouth Municipal Airport|41.365|-86.300|5|small|0
KC75||Lacon|US|US-IL|Marshall County Airport|41.018|-89.386|5|small|0
KC83||Byron|US|US-CA|Byron Airport|37.826|-121.622|5|small|0
KCAD|CAD|Cadillac|US|US-MI|Wexford County Airport|44.276|-85.422|4|small|0
KCAE|CAE|Columbia|US|US-SC|Columbia Metropolitan Airport|33.938|-81.123|2|medium|1
KCAG|CIG|Craig|US|US-CO|Craig Moffat Airport|40.495|-107.522|3|small|0
KCAK|CAK|Akron|US|US-OH|Akron Canton Regional Airport|40.916|-81.442|3|medium|1
KCAO|CAO|Clayton|US|US-NM|Clayton Municipal Airpark|36.446|-103.167|3|small|0
KCAR|CAR|Caribou|US|US-ME|Caribou Municipal Airport|46.871|-68.018|1|medium|0
KCAV||Clarion|US|US-IA|Clarion Municipal Airport|42.742|-93.759|5|small|0
KCBE|CBE|Wiley Ford|US|US-WV|Greater Cumberland Regional Airport|39.615|-78.761|4|small|0
KCBF|CBF|Council Bluffs|US|US-IA|Council Bluffs Municipal Airport|41.259|-95.761|7|small|0
KCBG||Cambridge|US|US-MN|Cambridge Municipal Airport|45.557|-93.264|6|small|0
KCBK|CBK|Colby|US|US-KS|Shalz Field|39.428|-101.047|4|small|0
KCBM|CBM|Columbus|US|US-MS|Columbus Air Force Base|33.644|-88.444|4|medium|0
KCCA||Clinton|US|US-AR|Clinton Municipal Airport|35.598|-92.452|5|small|0
KCCB|CCB|Upland|US|US-CA|Upland-Cable Airport|34.112|-117.688|6|small|0
KCCO||Newnan|US|US-GA|Newnan Coweta County Airport|33.312|-84.770|6|small|0
KCCR|CCR|Concord|US|US-CA|Buchanan Field|37.990|-122.057|5|medium|1
KCCY|CCY|Charles City|US|US-IA|Northeast Iowa Regional Airport|43.073|-92.611|4|medium|0
KCDA|LLX|Lyndonville|US|US-VT|Caledonia County Airport|44.569|-72.018|6|small|0
KCDC|CDC|Cedar City|US|US-UT|Cedar City Regional Airport|37.701|-113.099|1|medium|1
KCDD||Crane Lake|US|US-MN|Scotts Seaplane Base|48.267|-92.483|4|seaplane_base|0
KCDH|CDH|Camden|US|US-AR|Harrell Field|33.623|-92.763|5|small|0
KCDI||Cambridge|US|US-OH|Cambridge Municipal Airport|39.975|-81.578|6|small|0
KCDN|CDN|Camden|US|US-SC|Woodward Field|34.284|-80.565|5|small|0
KCDR|CDR|Chadron|US|US-NE|Chadron Municipal Airport|42.838|-103.095|3|medium|1
KCDS|CDS|Childress|US|US-TX|Childress Municipal Airport|34.434|-100.288|3|medium|0
KCDW|CDW|Caldwell|US|US-NJ|Essex County Airport|40.875|-74.281|5|small|0
KCEC|CEC|Crescent City|US|US-CA|Jack Mc Namara Field Airport|41.779|-124.236|3|medium|1
KCEF|CEF|Chicopee|US|US-MA|Westover Metropolitan Airport / Westover Air Reserve Base|42.194|-72.535|5|medium|0
KCEU|CEU|Clemson|US|US-SC|Oconee County Regional Airport|34.672|-82.886|5|small|0
KCEV|CEV|Connersville|US|US-IN|Mettel Field|39.699|-85.130|6|small|0
KCEW|CEW|Crestview|US|US-FL|Bob Sikes Airport|30.779|-86.522|3|medium|0
KCEY|CEY|Murray|US|US-KY|Murray-Calloway County Airport Kyle-Oakley Field|36.665|-88.373|5|small|0
KCEZ|CEZ|Cortez|US|US-CO|Cortez Municipal Airport|37.303|-108.628|4|medium|1
KCFD|CFD|Bryan|US|US-TX|Coulter Field|30.716|-96.331|6|small|0
KCFE||Buffalo|US|US-MN|Buffalo Municipal Airport|45.159|-93.843|6|small|0
KCFJ||Crawfordsville|US|US-IN|Crawfordsville Regional Airport|39.976|-86.920|5|small|0
KCFO||Denver|US|US-CO|Colorado Air and Space Port|39.784|-104.538|7|small|0
KCFS|TZC|Caro|US|US-MI|Tuscola Area Airport|43.459|-83.446|5|small|0
KCFV|CFV|Coffeyville|US|US-KS|Coffeyville Municipal Airport|37.094|-95.572|4|small|0
KCGC||Crystal River|US|US-FL|Crystal River Airport|28.867|-82.571|5|small|0
KCGE|CGE|Cambridge|US|US-MD|Cambridge Dorchester Airport|38.539|-76.030|4|small|0
KCGF|CGF|Cleveland|US|US-OH|Cuyahoga County Airport|41.565|-81.486|5|medium|0
KCGI|CGI|Cape Girardeau|US|US-MO|Cape Girardeau Regional Airport|37.225|-89.571|2|medium|1
KCGS|CGS|College Park|US|US-MD|College Park Airport|38.981|-76.922|6|small|0
KCGZ|CGZ|Casa Grande|US|US-AZ|Casa Grande Municipal Airport|32.955|-111.767|4|small|0
KCHA|CHA|Chattanooga|US|US-TN|Chattanooga Metropolitan Airport (Lovell Field)|35.035|-85.204|3|medium|1
KCHD||Chandler|US|US-AZ|Chandler Municipal Airport|33.269|-111.811|6|small|0
KCHK|CHK|Chickasha|US|US-OK|Chickasha Municipal Airport|35.097|-97.968|5|small|0
KCHO|CHO|Charlottesville|US|US-VA|Charlottesville Albemarle Airport|38.139|-78.453|3|medium|1
KCHS|CHS|Charleston|US|US-SC|Charleston International Airport|32.896|-80.038|1|large|1
KCHT||Chillicothe|US|US-MO|Chillicothe Municipal Airport|39.782|-93.496|6|small|0
KCIC|CIC|Chico|US|US-CA|Chico Regional Airport|39.796|-121.858|5|small|0
KCID|CID|Cedar Rapids|US|US-IA|The Eastern Iowa Airport|41.885|-91.711|3|medium|1
KCII||Choteau|US|US-MT|Choteau Airport|47.828|-112.168|4|small|0
KCIN|CIN|Carroll|US|US-IA|Arthur N Neu Airport|42.046|-94.789|4|small|0
KCIR|CIR|Cairo|US|US-IL|Cairo Regional Airport|37.064|-89.220|5|small|0
KCIU|CIU|Kincheloe|US|US-MI|Chippewa County International Airport|46.242|-84.462|5|medium|1
KCJR||Culpeper|US|US-VA|Culpeper Regional Airport|38.527|-77.859|4|small|0
KCKB|CKB|Bridgeport|US|US-WV|North Central West Virginia Airport|39.297|-80.228|4|medium|1
KCKC|GRM|Grand Marais|US|US-MN|Grand Marais Cook County Airport|47.838|-90.383|5|small|0
KCKF||Cordele|US|US-GA|Crisp County Cordele Airport|31.989|-83.774|4|small|0
KCKI||Kingstree|US|US-SC|Williamsburg Regional Airport|33.717|-79.857|4|small|0
KCKM|CKM|Clarksdale|US|US-MS|Fletcher Field|34.300|-90.512|4|small|0
KCKN|CKN|Crookston|US|US-MN|Crookston Municipal Kirkwood Field|47.842|-96.622|5|small|0
KCKP||Cherokee|US|US-IA|Cherokee County Regional Airport|42.732|-95.556|5|small|0
KCKV|CKV|Clarksville|US|US-TN|Clarksville–Montgomery County Regional Airport|36.622|-87.415|6|small|0
KCKZ||Perkasie|US|US-PA|Pennridge Airport|40.389|-75.290|6|small|0
KCLE|CLE|Cleveland|US|US-OH|Cleveland Hopkins International Airport|41.412|-81.850|2|large|1
KCLI|CLI|Clintonville|US|US-WI|Clintonville Municipal Airport|44.614|-88.731|4|small|0
KCLK|CLK|Clinton|US|US-OK|Clinton Regional Airport|35.538|-98.933|5|small|0
KCLL|CLL|College Station|US|US-TX|Easterwood Field|30.589|-96.364|3|medium|1
KCLM|CLM|Port Angeles|US|US-WA|William R Fairchild International Airport|48.120|-123.500|4|medium|0
KCLS|CLS|Chehalis|US|US-WA|Chehalis Centralia Airport|46.677|-122.983|5|small|0
KCLT|CLT|Charlotte|US|US-NC|Charlotte Douglas International Airport|35.214|-80.943|3|large|1
KCLW|CLW|Clearwater|US|US-FL|Clearwater Air Park|27.977|-82.759|7|small|0
KCMA||Camarillo|US|US-CA|Camarillo Airport|34.214|-119.094|4|medium|0
KCMD||Cullman|US|US-AL|Cullman Regional Airport-Folsom Field|34.269|-86.858|5|small|0
KCMH|CMH|Columbus|US|US-OH|John Glenn Columbus International Airport|39.998|-82.892|2|large|1
KCMI|CMI|Savoy|US|US-IL|University of Illinois Willard Airport|40.040|-88.276|3|medium|1
KCMR||Williams|US|US-AZ|H.A. Clark Memorial Field|35.306|-112.194|5|small|0
KCMX|CMX|Hancock|US|US-MI|Houghton County Memorial Airport|47.168|-88.489|3|medium|1
KCMY|CMY|Sparta|US|US-WI|Sparta Fort McCoy Airport|43.958|-90.738|5|small|0
KCNB||Canby|US|US-MN|Myers Field Airport|44.730|-96.266|5|small|0
KCNC||Chariton|US|US-IA|Chariton Municipal Airport|41.020|-93.360|4|small|0
KCNI||Canton|US|US-GA|Cherokee County Regional Airport|34.311|-84.424|5|small|0
KCNK|CNK|Concordia|US|US-KS|Blosser Municipal Airport|39.549|-97.652|2|small|0
KCNM|CNM|Carlsbad|US|US-NM|Cavern City Air Terminal|32.338|-104.263|4|medium|1
KCNO|CNO|Chino|US|US-CA|Chino Airport|33.975|-117.637|6|small|0
KCNU|CNU|Chanute|US|US-KS|Chanute Martin Johnson Airport|37.668|-95.487|3|medium|0
KCNW|CNW|Waco|US|US-TX|TSTC Waco Airport|31.641|-97.073|6|small|0
KCNY|CNY|Moab|US|US-UT|Canyonlands Regional Airport|38.755|-109.755|4|medium|1
KCOD|COD|Cody|US|US-WY|Yellowstone Regional Airport|44.520|-109.024|3|medium|1
KCOE|COE|Coeur d'Alene|US|US-ID|Coeur D'Alene Airport - Pappy Boyington Field|47.774|-116.820|5|medium|0
KCOF|COF|Cocoa Beach|US|US-FL|Patrick Space Force Base|28.235|-80.610|5|medium|0
KCOI|COI|Merritt Island|US|US-FL|Merritt Island Airport|28.342|-80.686|9|small|0
KCOM|COM|Coleman|US|US-TX|Coleman Municipal Airport|31.841|-99.404|5|small|0
KCON|CON|Concord|US|US-NH|Concord Municipal Airport|43.203|-71.502|3|medium|0
KCOQ||Cloquet|US|US-MN|Cloquet Carlton County Airport|46.701|-92.504|6|small|0
KCOS|COS|Colorado Springs|US|US-CO|Colorado Springs Airport|38.806|-104.701|3|large|1
KCOT|COT|Cotulla|US|US-TX|Cotulla-La Salle County Airport|28.457|-99.220|3|small|0
KCOU|COU|Columbia|US|US-MO|Columbia Regional Airport|38.818|-92.220|3|medium|1
KCPC||Whiteville|US|US-NC|Columbus County Municipal Airport|34.273|-78.715|4|small|0
KCPF||Chavies|US|US-KY|Wendell H Ford Airport|37.385|-83.260|6|small|0
KCPK||Chesapeake|US|US-VA|Chesapeake Regional Airport|36.666|-76.321|5|small|0
KCPP||Greensboro|US|US-GA|Greene County Regional Airport|33.598|-83.138|5|small|0
KCPR|CPR|Casper|US|US-WY|Casper-Natrona County International Airport|42.907|-106.462|1|medium|1
KCPS|CPS|Cahokia/St Louis|US|US-IL|St Louis Downtown Airport|38.571|-90.156|5|small|0
KCPT||Cleburne|US|US-TX|Cleburne Regional Airport|32.354|-97.434|5|small|0
KCPU||San Andreas|US|US-CA|Calaveras Co Maury Rasmussen Field|38.146|-120.648|5|small|0
KCQB||Chandler|US|US-OK|Chandler Regional Airport|35.724|-96.820|4|small|0
KCQF||Fairhope|US|US-AL|H L Sonny Callahan Airport|30.461|-87.877|5|small|0
KCQM||Cook|US|US-MN|Cook Municipal Airport|47.822|-92.689|5|small|0
KCQW|HCW|Cheraw|US|US-SC|Cheraw Municipal Airport/Lynch Bellinger Field|34.713|-79.957|5|small|0
KCQX||Chatham|US|US-MA|Chatham Municipal Airport|41.688|-69.990|4|small|0
KCRE|CRE|North Myrtle Beach|US|US-SC|Grand Strand Airport|33.812|-78.724|5|medium|0
KCRG|CRG|Jacksonville|US|US-FL|Jacksonville Executive at Craig Airport|30.336|-81.514|6|medium|0
KCRP|CRP|Corpus Christi|US|US-TX|Corpus Christi International Airport|27.770|-97.501|2|medium|1
KCRQ|CLD|Carlsbad|US|US-CA|McClellan-Palomar Airport|33.128|-117.280|5|medium|1
KCRS|CRS|Corsicana|US|US-TX|C David Campbell Field Corsicana Municipal Airport|32.028|-96.401|4|small|0
KCRW|CRW|Charleston|US|US-WV|Yeager Airport|38.373|-81.593|2|medium|1
KCRX|CRX|Corinth|US|US-MS|Roscoe Turner Airport|34.915|-88.604|5|small|0
KCSB||Cambridge|US|US-NE|Cambridge Municipal Airport|40.307|-100.162|9|small|0
KCSG|CSG|Columbus|US|US-GA|Columbus Airport|32.516|-84.940|2|medium|1
KCSM|CSM|Clinton|US|US-OK|Clinton Sherman Airport|35.340|-99.201|4|small|0
KCSQ|CSQ|Creston|US|US-IA|Creston Municipal Airport|41.021|-94.363|5|small|0
KCSV|CSV|Crossville|US|US-TN|Crossville Memorial Airport Whitson Field|35.951|-85.085|3|medium|0
KCTB|CTB|Cut Bank|US|US-MT|Cut Bank International Airport|48.609|-112.378|3|medium|0
KCTJ||Carrollton|US|US-GA|West Georgia Regional Airport / O V Gray Field|33.631|-85.152|5|small|0
KCTY|CTY|Cross City|US|US-FL|Cross City Airport|29.635|-83.105|4|small|0
KCTZ|CTZ|Clinton|US|US-NC|Sampson County Airport|34.976|-78.365|5|small|0
KCUB|CUB|Columbia|US|US-SC|Jim Hamilton L.B. Owens Airport|33.971|-80.995|6|medium|0
KCUH|CUH|Cushing|US|US-OK|Cushing Municipal Airport|35.950|-96.772|5|small|0
KCUL||Carmi|US|US-IL|Carmi Municipal Airport|38.090|-88.123|5|small|0
KCUT||Custer|US|US-SD|Custer County Airport|43.733|-103.618|5|small|0
KCVB||Castroville|US|US-TX|Castroville Municipal Airport|29.342|-98.851|6|small|0
KCVC||Covington|US|US-GA|Covington Municipal Airport|33.632|-83.850|5|small|0
KCVG|CVG|Cincinnati / Covington|US|US-KY|Cincinnati Northern Kentucky International Airport|39.049|-84.668|1|large|1
KCVH|HLI|Hollister|US|US-CA|Hollister Municipal Airport|36.893|-121.410|5|small|0
KCVN|CVN|Clovis|US|US-NM|Clovis Municipal Airport|34.427|-103.079|6|medium|1
KCVO|CVO|Corvallis|US|US-OR|Corvallis Municipal Airport|44.497|-123.290|5|medium|0
KCVS|CVS|Clovis|US|US-NM|Cannon Air Force Base|34.383|-103.322|3|medium|0
KCVX||Charlevoix|US|US-MI|Charlevoix Municipal Airport|45.305|-85.275|5|small|1
KCWA|CWA|Mosinee|US|US-WI|Central Wisconsin Airport|44.777|-89.670|6|medium|1
KCWC|KIP|Wichita Falls|US|US-TX|Kickapoo Downtown Airport|33.858|-98.490|6|small|0
KCWF|CWF|Lake Charles|US|US-LA|Chennault International Airport|30.211|-93.143|6|small|0
KCWI|CWI|Clinton|US|US-IA|Clinton Municipal Airport|41.831|-90.329|5|small|0
KCWV||Claxton|US|US-GA|Claxton Evans County Airport|32.195|-81.870|5|small|0
KCXE||Chase City|US|US-VA|Chase City Municipal Airport|36.788|-78.502|6|small|0
KCXL|CXL|Calexico|US|US-CA|Calexico International Airport|32.669|-115.513|9|small|0
KCXO|CXO|Houston|US|US-TX|Conroe-North Houston Regional Airport|30.352|-95.414|5|medium|0
KCXP|CSN|Carson City|US|US-NV|Carson Airport|39.194|-119.734|5|medium|0
KCXU||Camilla|US|US-GA|Camilla Mitchell County Airport|31.213|-84.235|5|small|0
KCXW||Conway|US|US-AR|Conway Regional Airport|35.020|-92.555|5|small|0
KCXY|HAR|Harrisburg|US|US-PA|Capital City Airport|40.217|-76.852|7|small|0
KCYO||Circleville|US|US-OH|Pickaway County Memorial Airport|39.516|-82.982|7|small|0
KCYS|CYS|Cheyenne|US|US-WY|Cheyenne Regional Jerry Olson Field|41.156|-104.812|2|medium|1
KCZK|CZK|Cascade Locks|US|US-OR|Cascade Locks State Airport|45.677|-121.879|4|small|0
KCZL||Calhoun|US|US-GA|Tom B. David Field|34.455|-84.939|5|small|0
KCZT|CZT|Carrizo Springs|US|US-TX|Dimmit County Airport|28.522|-99.824|4|small|0
KD07||Faith|US|US-SD|Faith Municipal Airport|45.036|-102.020|4|small|0
KD09||Bottineau|US|US-ND|Bottineau Municipal Airport|48.830|-100.417|5|small|0
KD39||Sauk Centre|US|US-MN|Sauk Centre Municipal Airport|45.707|-94.933|5|small|0
KD50||Crosby|US|US-ND|Crosby Municipal Airport|48.929|-103.297|5|small|0
KD55||Langdon|US|US-ND|Robertson Field|48.753|-98.393|5|small|0
KD57||Glen Ullin|US|US-ND|Glen Ullin Regional Airport|46.813|-101.860|4|small|0
KD73||Monroe|US|US-GA|Monroe Walton County Airport|33.782|-83.693|6|small|0
KDAA|DAA|Fort Belvoir|US|US-VA|Davison Army Air Field|38.715|-77.181|6|medium|0
KDAB|DAB|Daytona Beach|US|US-FL|Daytona Beach International Airport|29.183|-81.059|3|medium|1
KDAG|DAG|Daggett|US|US-CA|Barstow Daggett Airport|34.854|-116.787|3|medium|0
KDAL|DAL|Dallas|US|US-TX|Dallas Love Field|32.845|-96.848|6|large|1
KDAN|DAN|Danville|US|US-VA|Danville Regional Airport|36.573|-79.336|3|medium|0
KDAW||Rochester|US|US-NH|Skyhaven Airport|43.284|-70.929|6|small|0
KDAY|DAY|Dayton|US|US-OH|James M. Cox Dayton International Airport|39.902|-84.219|3|medium|1
KDBN|DBN|Dublin|US|US-GA|W H 'Bud' Barron Airport|32.564|-82.985|4|small|0
KDBQ|DBQ|Dubuque|US|US-IA|Dubuque Regional Airport|42.402|-90.710|3|medium|1
KDCA|DCA|Washington|US|US-DC|Ronald Reagan Washington National Airport|38.852|-77.038|5|large|1
KDCM||Chester|US|US-SC|Chester Catawba Regional Airport|34.789|-81.196|5|small|0
KDCU|DCU|Decatur|US|US-AL|Pryor Field Regional Airport|34.653|-86.945|6|small|0
KDCY||Washington|US|US-IN|Daviess County Airport|38.700|-87.130|4|small|0
KDDC|DDC|Dodge City|US|US-KS|Dodge City Regional Airport|37.763|-99.966|1|medium|1
KDDH||Bennington|US|US-VT|William H Morse State Airport|42.891|-73.246|5|small|0
KDEC|DEC|Decatur|US|US-IL|Decatur Airport|39.835|-88.866|4|medium|1
KDED||Deland|US|US-FL|Deland Municipal Sidney H Taylor Field|29.067|-81.284|6|small|0
KDEH|DEH|Decorah|US|US-IA|Decorah Municipal Airport|43.276|-91.739|4|small|0
KDEN|DEN|Denver|US|US-CO|Denver International Airport|39.860|-104.674|0|large|1
KDEQ||DeQueen|US|US-AR|J Lynn Helms Sevier County Airport|34.047|-94.399|4|small|0
KDET|DET|Detroit|US|US-MI|Coleman A. Young Municipal Airport|42.409|-83.010|5|medium|0
KDEW||Deer Park|US|US-WA|Deer Park Airport|47.967|-117.427|5|small|0
KDFI|DFI|Defiance|US|US-OH|Defiance Memorial Airport|41.338|-84.429|4|small|0
KDFW|DFW|Dallas-Fort Worth|US|US-TX|Dallas Fort Worth International Airport|32.897|-97.038|0|large|1
KDGW|DGW|Douglas|US|US-WY|Converse County Airport|42.797|-105.386|4|small|0
KDHN|DHN|Dothan|US|US-AL|Dothan Regional Airport|31.321|-85.450|3|medium|1
KDHT|DHT|Dalhart|US|US-TX|Dalhart Municipal Airport|36.023|-102.547|4|medium|0
KDIJ||Driggs|US|US-ID|Driggs/Reed Memorial Airport|43.743|-111.097|5|small|0
KDIK|DIK|Dickinson|US|US-ND|Dickinson Theodore Roosevelt Regional Airport|46.798|-102.802|3|medium|1
KDJT|DJT|West Palm Beach|US|US-FL|President Donald J. Trump International Airport|26.683|-80.096|3|large|1
KDKB||DeKalb|US|US-IL|DeKalb Taylor Municipal Airport|41.936|-88.704|5|small|0
KDKK|DKK|Dunkirk|US|US-NY|Chautauqua County-Dunkirk Airport|42.492|-79.273|4|small|0
KDKR||Crockett|US|US-TX|Houston County Airport|31.307|-95.404|5|small|0
KDKX||Knoxville|US|US-TN|Knoxville Downtown Island Airport|35.964|-83.874|6|small|0
KDLF|DLF|Del Rio|US|US-TX|Laughlin Air Force Base|29.360|-100.778|6|medium|0
KDLH|DLH|Duluth|US|US-MN|Duluth International Airport|46.842|-92.199|2|medium|1
KDLL||Baraboo|US|US-WI|Baraboo Wisconsin Dells Regional Airport|43.523|-89.770|5|small|0
KDLN|DLN|Dillon|US|US-MT|Dillon Airport|45.255|-112.553|3|small|0
KDLO||Delano|US|US-CA|Delano Municipal Airport|35.746|-119.237|6|small|0
KDLS|DLS|Dallesport / The Dalles|US|US-OR|Columbia Gorge Regional Airport|45.621|-121.171|3|medium|0
KDLZ||Delaware|US|US-OH|Delaware Municipal Airport|40.280|-83.115|6|small|0
KDMA|DMA|Tucson|US|US-AZ|Davis Monthan Air Force Base|32.167|-110.883|6|medium|0
KDMN|DMN|Deming|US|US-NM|Deming Municipal Airport|32.262|-107.721|3|medium|0
KDMO|DMO|Sedalia|US|US-MO|Sedalia Memorial Airport|38.707|-93.176|5|small|0
KDMW||Westminster|US|US-MD|Carroll County Regional Jack B Poage Field|39.608|-77.008|5|small|0
KDNA||Santa Teresa|US|US-NM|Doña Ana County International Jetport|31.881|-106.705|6|small|0
KDNL|DNL|Augusta|US|US-GA|Daniel Field|33.466|-82.039|7|medium|0
KDNN|DNN|Dalton|US|US-GA|Dalton Municipal Airport|34.723|-84.870|5|small|0
KDNS|DNS|Denison|US|US-IA|Denison Municipal Airport|41.986|-95.381|5|small|0
KDNV|DNV|Danville|US|US-IL|Vermilion Regional Airport|40.199|-87.597|4|small|0
KDOV|DOV|Dover|US|US-DE|Dover Civil Air Terminal/Dover Air Force Base|39.130|-75.466|3|medium|1
KDPA|DPA|Chicago/West Chicago|US|US-IL|Dupage Airport|41.908|-88.249|6|medium|0
KDPG|DPG|Dugway Proving Ground|US|US-UT|Michael AAF (Dugway Proving Ground) Airport|40.197|-112.935|4|small|0
KDPL||Kenansville|US|US-NC|Duplin County Airport|35.000|-77.982|5|small|0
KDQH||Douglas|US|US-GA|Douglas Municipal Gene Chambers Airport|31.477|-82.860|5|small|0
KDRA|DRA|Mercury|US|US-NV|Desert Rock Airport|36.619|-116.033|3|medium|0
KDRI|DRI|DeRidder|US|US-LA|Beauregard Regional Airport|30.832|-93.340|5|medium|0
KDRM|DRE|Drummond Island|US|US-MI|Drummond Island Airport|46.009|-83.744|5|small|0
KDRO|DRO|Durango|US|US-CO|Durango La Plata County Airport|37.152|-107.754|4|medium|1
KDRP||Colt|US|US-AR|Delta Regional Airport|35.120|-90.826|4|small|0
KDRT|DRT|Del Rio|US|US-TX|Del Rio International Airport|29.374|-100.927|2|medium|0
KDSM|DSM|Des Moines|US|US-IA|Des Moines International Airport|41.534|-93.657|1|large|1
KDSV|DSV|Dansville|US|US-NY|Dansville Municipal Airport|42.571|-77.713|4|small|0
KDTA|DTA|Delta|US|US-UT|Delta Municipal Airport|39.381|-112.508|3|small|0
KDTL|DTL|Detroit Lakes|US|US-MN|Detroit Lakes Airport|46.824|-95.883|5|small|0
KDTN|DTN|Shreveport|US|US-LA|Shreveport Downtown Airport|32.540|-93.745|7|small|0
KDTO||Denton|US|US-TX|Denton Enterprise Airport|33.202|-97.198|5|small|0
KDTS|DSI|Destin|US|US-FL|Destin Executive Airport|30.400|-86.471|4|medium|1
KDTW|DTW|Detroit|US|US-MI|Detroit Metropolitan Wayne County Airport|42.214|-83.354|1|large|1
KDUA|DUA|Durant|US|US-OK|Durant Regional Airport - Eaker Field|33.940|-96.395|4|medium|0
KDUB||Dubois|US|US-WY|Dubois Municipal Airport|43.548|-109.690|4|small|0
KDUC|DUC|Duncan|US|US-OK|Halliburton Field|34.471|-97.960|5|small|0
KDUG|DUG|Douglas Bisbee|US|US-AZ|Bisbee Douglas International Airport|31.464|-109.605|3|medium|0
KDUH||Lambertville|US|US-MI|Toledo Suburban Airport|41.736|-83.655|6|small|0
KDUJ|DUJ|Dubois|US|US-PA|DuBois Regional Airport|41.178|-78.899|4|medium|1
KDUX||Dumas|US|US-TX|Moore County Airport|35.858|-102.013|5|small|0
KDVK||Danville|US|US-KY|Stuart Powell Field|37.579|-84.774|4|small|0
KDVL|DVL|Devils Lake|US|US-ND|Devils Lake Regional Airport|48.115|-98.909|3|medium|1
KDVN|DVN|Davenport|US|US-IA|Davenport Municipal Airport|41.610|-90.590|5|small|0
KDVO|NOT|Novato|US|US-CA|Marin County Airport - Gnoss Field|38.144|-122.556|5|small|0
KDVP|NSL|Slayton|US|US-MN|Slayton Municipal Airport|43.987|-95.783|5|small|0
KDVT|DVT|Phoenix|US|US-AZ|Phoenix Deer Valley Airport|33.688|-112.083|6|small|0
KDWA||Davis/Woodland/Winters|US|US-CA|Yolo County Davis Woodland Winters Airport|38.579|-121.857|7|small|0
KDWH|DWH|Houston|US|US-TX|David Wayne Hooks Memorial Airport|30.062|-95.553|6|small|0
KDWU||Worthington|US|US-KY|Ashland Regional Airport|38.555|-82.738|5|small|0
KDWX||Dixon|US|US-WY|Dixon Airport|41.038|-107.497|4|small|0
KDXR|DXR|Danbury|US|US-CT|Danbury Municipal Airport|41.372|-73.482|5|medium|0
KDXX||Louisburg|US|US-MN|Lac Qui Parle County Airport|44.986|-96.178|5|small|0
KDYA||Demopolis|US|US-AL|Demopolis Municipal Airport|32.464|-87.954|4|small|0
KDYB||Summerville|US|US-SC|Summerville Airport|33.063|-80.279|5|small|0
KDYL|DYL|Doylestown|US|US-PA|Doylestown Airport|40.333|-75.122|5|small|0
KDYR||Dyersburg|US|US-TN|Dyersburg Regional Airport|35.999|-89.405|3|small|0
KDYS|DYS|Abilene|US|US-TX|Dyess Air Force Base|32.421|-99.855|6|medium|0
KDYT||Duluth|US|US-MN|Sky Harbor Airport|46.722|-92.043|6|small|0
KDZB||Horseshoe Bay|US|US-TX|Horseshoe Bay Resort Airpark|30.527|-98.359|4|small|0
KDZJ||Blairsville|US|US-GA|Blairsville Airport|34.855|-83.997|5|small|0
KE35||Fabens|US|US-TX|Fabens Airport|31.517|-106.147|6|small|0
KE38|ALE|Alpine|US|US-TX|Alpine Casparis Municipal Airport|30.384|-103.684|5|small|0
KE57||Denver City|US|US-TX|Denver City Airport|32.976|-102.842|5|small|0
KEAN|EAN|Wheatland|US|US-WY|Phifer Airfield|42.056|-104.929|5|small|0
KEAR|EAR|Kearney|US|US-NE|Kearney Regional Airport|40.727|-99.007|4|medium|1
KEAT|EAT|Wenatchee|US|US-WA|Pangborn Memorial Airport|47.399|-120.207|3|medium|1
KEAU|EAU|Eau Claire|US|US-WI|Chippewa Valley Regional Airport|44.866|-91.484|3|medium|1
KEBA||Elberton|US|US-GA|Elbert County Airport Patz Field|34.095|-82.818|4|small|0
KEBG||Edinburg|US|US-TX|South Texas International at Edinburg Airport|26.442|-98.122|5|small|0
KEBS|EBS|Webster City|US|US-IA|Webster City Municipal Airport|42.437|-93.870|5|small|0
KECG|ECG|Elizabeth City|US|US-NC|Elizabeth City Regional Airport & Coast Guard Air Station|36.261|-76.175|4|medium|0
KECP|ECP|Panama City Beach|US|US-FL|Northwest Florida Beaches International Airport|30.357|-85.795|3|medium|1
KECS|ECS|Newcastle|US|US-WY|Mondell Field|43.884|-104.314|3|small|0
KECU||Rocksprings|US|US-TX|Edwards County Airport|29.947|-100.174|4|small|0
KEDC||Pflugerville|US|US-TX|Austin Executive Airport|30.398|-97.567|5|medium|1
KEDE|EDE|Edenton|US|US-NC|Northeastern Regional Airport|36.028|-76.567|4|small|0
KEDJ||Bellefontaine|US|US-OH|Bellefontaine Regional Airport|40.372|-83.819|5|small|0
KEDN|ETS|Enterprise|US|US-AL|Enterprise Municipal Airport|31.300|-85.900|6|small|0
KEDU||Davis|US|US-CA|University Airport|38.532|-121.786|5|small|0
KEDW|EDW|Edwards|US|US-CA|Edwards Air Force Base|34.911|-117.886|4|medium|0
KEED|EED|Needles|US|US-CA|Needles Airport|34.766|-114.623|4|medium|0
KEEN|EEN|Keene|US|US-NH|Dillant Hopkins Airport|42.898|-72.271|4|medium|0
KEEO||Meeker|US|US-CO|Meeker Coulter Field|40.049|-107.886|4|small|0
KEET||Alabaster|US|US-AL|Shelby County Airport|33.177|-86.783|5|medium|0
KEFC||Belle Fourche|US|US-SD|Belle Fourche Municipal Airport|44.734|-103.862|9|small|0
KEFD|EFD|Houston|US|US-TX|Ellington Airport|29.607|-95.159|7|medium|0
KEFK|EFK|Newport|US|US-VT|Northeast Kingdom International Airport|44.889|-72.229|4|small|0
KEFT||Monroe|US|US-WI|Monroe Municipal Airport|42.615|-89.590|4|small|0
KEGE|EGE|Eagle|US|US-CO|Eagle County Regional Airport|39.643|-106.918|3|medium|1
KEGI|EGI|Crestview|US|US-FL|Duke Field|30.650|-86.523|6|medium|0
KEGT||Wellington|US|US-KS|Wellington Municipal Airport|37.324|-97.388|5|small|0
KEGV|EGV|Eagle River|US|US-WI|Eagle River Union Airport|45.932|-89.268|4|small|0
KEHA||Elkhart|US|US-KS|Elkhart Morton County Airport|37.001|-101.880|3|small|0
KEHO||Shelby|US|US-NC|Shelby-Cleveland County Regional Airport|35.256|-81.601|5|small|0
KEHR||Henderson|US|US-KY|Henderson City County Airport|37.808|-87.686|5|small|0
KEIK||Erie|US|US-CO|Erie Municipal Airport|40.010|-105.048|7|small|0
KEKA|EKA|Eureka|US|US-CA|Murray Field|40.803|-124.113|6|medium|0
KEKM|EKI|Elkhart|US|US-IN|Elkhart Municipal Airport|41.719|-86.003|5|small|0
KEKN|EKN|Elkins|US|US-WV|Elkins-Randolph County Regional Airport|38.890|-79.858|3|medium|0
KEKO|EKO|Elko|US|US-NV|Elko Regional Airport|40.825|-115.792|1|medium|1
KEKQ||Monticello|US|US-KY|Wayne County Airport|36.855|-84.856|4|small|0
KEKS||Ennis|US|US-MT|Ennis Big Sky Airport|45.272|-111.649|4|small|0
KEKX|EKX|Elizabethtown|US|US-KY|Addington Field / Elizabethtown Regional Airport|37.686|-85.925|4|small|0
KEKY||Bessemer|US|US-AL|Bessemer Airport|33.313|-86.926|6|small|0
KELA|ELA|Eagle Lake|US|US-TX|Eagle Lake Airport|29.601|-96.322|6|small|0
KELD|ELD|El Dorado|US|US-AR|South Arkansas Regional Airport at Goodwin Field|33.221|-92.813|3|medium|1
KELK|ELK|Elk City|US|US-OK|Elk City Regional Business Airport|35.431|-99.394|6|small|0
KELM|ELM|Elmira/Corning|US|US-NY|Elmira Corning Regional Airport|42.160|-76.892|4|medium|1
KELN|ELN|Ellensburg|US|US-WA|Bowers Field|47.033|-120.531|5|small|0
KELO|LYU|Ely|US|US-MN|Ely Municipal Airport|47.825|-91.831|4|medium|0
KELP|ELP|El Paso|US|US-TX|El Paso International Airport|31.810|-106.376|2|large|1
KELY|ELY|Ely|US|US-NV|Ely Airport Yelland Field|39.300|-114.842|2|medium|0
KELZ|ELZ|Wellsville|US|US-NY|Wellsville Municipal Airport - Tarantine Field|42.110|-77.990|4|small|0
KEMM|EMM|Kemmerer|US|US-WY|Kemmerer Municipal Airport|41.824|-110.557|4|small|0
KEMP|EMP|Emporia|US|US-KS|Emporia Municipal Airport|38.332|-96.191|4|small|0
KEMT|EMT|El Monte|US|US-CA|San Gabriel Valley Airport|34.086|-118.035|5|small|0
KEMV||Emporia|US|US-VA|Emporia Greensville Regional Airport|36.687|-77.483|5|small|0
KEND|END|Enid|US|US-OK|Vance Air Force Base|36.339|-97.916|4|medium|0
KENL|ENL|Centralia|US|US-IL|Centralia Municipal Airport|38.515|-89.091|6|small|0
KENV|ENV|Wendover|US|US-UT|Wendover Airport|40.719|-114.031|3|medium|0
KENW|ENW|Kenosha|US|US-WI|Kenosha Regional Airport|42.596|-87.928|4|medium|0
KEOD||Clarksville (Fort Campbell)|US|US-TN|Sabre Army Heliport (Fort Campbell)|36.568|-87.481|6|heliport|0
KEOE||Newberry|US|US-SC|Newberry County Airport|34.309|-81.640|5|small|0
KEOK|EOK|Keokuk|US|US-IA|Keokuk Municipal Airport|40.460|-91.428|5|small|0
KEOP||Waverly|US|US-OH|Pike County Airport|39.167|-82.928|6|small|0
KEOS|EOS|Neosho|US|US-MO|Neosho Hugh Robinson Airport|36.811|-94.392|9|small|0
KEPH|EPH|Ephrata|US|US-WA|Ephrata Municipal Airport|47.308|-119.516|4|small|0
KEPM||Eastport|US|US-ME|Eastport Municipal Airport|44.910|-67.013|9|small|0
KEQA|EDK|El Dorado|US|US-KS|Captain Jack Thomas El Dorado Airport|37.774|-96.818|5|small|0
KEQY||Monroe|US|US-NC|Charlotte-Monroe Executive Airport|35.019|-80.620|5|small|0
KERI|ERI|Erie|US|US-PA|Erie International Tom Ridge Field|42.083|-80.174|3|medium|1
KERV|ERV|Kerrville|US|US-TX|Kerrville / Kerr County Airport at Louis Schreiner Field|29.977|-99.086|4|small|0
KERY||Newberry|US|US-MI|Luce County Airport|46.311|-85.457|3|small|0
KESC|ESC|Escanaba|US|US-MI|Delta County Airport|45.723|-87.089|3|medium|1
KESF|ESF|Alexandria|US|US-LA|Esler Army Airfield / Esler Regional Airport|31.394|-92.294|3|medium|0
KESN|ESN|Easton|US|US-MD|Easton Airport / Newnam Field|38.804|-76.069|5|small|0
KEST|EST|Estherville|US|US-IA|Estherville Municipal Airport|43.407|-94.746|5|small|0
KETB|ETB|West Bend|US|US-WI|West Bend Municipal Airport|43.422|-88.129|4|small|0
KETC||Tarboro|US|US-NC|Tarboro Edgecombe Airport|35.937|-77.547|5|small|0
KETH||Lake Valley Township|US|US-MN|Wheaton Municipal Airport|45.782|-96.544|5|small|0
KETN|ETN|Eastland|US|US-TX|Eastland Municipal Airport|32.414|-98.810|6|small|0
KEUF|EUF|Eufaula|US|US-AL|Weedon Field|31.951|-85.129|4|small|0
KEUG|EUG|Eugene|US|US-OR|Eugene Airport|44.125|-123.212|1|medium|1
KEUL||Caldwell|US|US-ID|Caldwell Executive Airport|43.642|-116.636|5|small|0
KEVB||New Smyrna Beach|US|US-FL|New Smyrna Beach Municipal Airport|29.056|-80.949|6|small|0
KEVM|EVM|Eveleth|US|US-MN|Eveleth–Virginia Municipal Airport|47.425|-92.499|5|small|0
KEVU||Maryville|US|US-MO|Northwest Missouri Regional Airport|40.353|-94.915|5|small|0
KEVV|EVV|Evansville|US|US-IN|Evansville Regional Airport|38.037|-87.532|2|medium|1
KEVW|EVW|Evanston|US|US-WY|Evanston-Uinta County Airport-Burns Field|41.275|-111.035|4|medium|0
KEWB|EWB|New Bedford|US|US-MA|New Bedford Regional Airport|41.676|-70.957|4|medium|1
KEWK|EWK|Newton|US|US-KS|Newton City-County Airport|38.058|-97.274|5|small|0
KEWN|EWN|New Bern|US|US-NC|Coastal Carolina Regional Airport|35.073|-77.043|3|medium|1
KEWR|EWR|Newark|US|US-NJ|Newark Liberty International Airport|40.689|-74.171|5|large|1
KEXX||Lexington|US|US-NC|Davidson County Executive Airport|35.781|-80.304|5|small|0
KEYE||Indianapolis|US|US-IN|Eagle Creek Airpark|39.831|-86.294|6|small|0
KEYF||Elizabethtown|US|US-NC|Curtis L Brown Jr Field|34.602|-78.579|5|small|0
KEYW|EYW|Key West|US|US-FL|Key West International Airport|24.556|-81.760|2|medium|1
KEZF||Fredericksburg|US|US-VA|Shannon Airport|38.267|-77.449|5|small|0
KEZM||Eastman|US|US-GA|Heart of Georgia Regional Airport|32.214|-83.128|5|small|0
KEZS||Shawano|US|US-WI|Shawano Municipal Airport|44.788|-88.560|6|small|0
KEZZ||Shoal Township|US|US-MO|Cameron Memorial Airport|39.728|-94.276|5|small|0
KF00||Bonham|US|US-TX|Jones Field|33.613|-96.179|5|small|0
KF17||Center|US|US-TX|Center Municipal Airport|31.832|-94.156|4|small|0
KF44||Athens|US|US-TX|Athens Municipal Airport|32.164|-95.828|5|small|0
KF45||West Palm Beach|US|US-FL|North Palm Beach County General Aviation Airport|26.844|-80.221|6|small|0
KF46||Rockwall|US|US-TX|Rockwall Municipal Airport|32.931|-96.436|5|small|0
KF70|RBK|Murrieta|US|US-CA|French Valley Airport|33.574|-117.128|4|small|0
KFAF|FAF|Newport News (Fort Eustis)|US|US-VA|Felker Army Air Field|37.133|-76.609|6|medium|0
KFAM|FAM|Farmington|US|US-MO|Farmington Regional Airport|37.761|-90.429|4|small|0
KFAR|FAR|Fargo|US|US-ND|Hector International Airport|46.921|-96.816|2|medium|1
KFAT|FAT|Fresno|US|US-CA|Fresno Yosemite International Airport|36.776|-119.718|2|large|1
KFAY|FAY|Fayetteville|US|US-NC|Fayetteville Regional Airport - Grannis Field|34.991|-78.880|3|medium|1
KFBG|FBG|Fort Bragg|US|US-NC|Simmons Army Air Field|35.132|-78.937|6|medium|0
KFBL|FBL|Faribault|US|US-MN|Faribault Municipal Airport-Liz Wall Strohfus Field|44.328|-93.313|5|small|0
KFBR|FBR|Fort Bridger|US|US-WY|Fort Bridger Airport|41.392|-110.407|3|small|0
KFCH|FCH|Fresno|US|US-CA|Fresno Chandler Executive Airport|36.732|-119.820|7|small|0
KFCI||North Chesterfield|US|US-VA|Richmond Executive-Chesterfield County Airport|37.407|-77.525|6|small|0
KFCM|FCM|Minneapolis|US|US-MN|Flying Cloud Airport|44.827|-93.457|6|small|0
KFCS|FCS|Fort Carson|US|US-CO|Butts AAF (Fort Carson) Air Field|38.678|-104.757|6|medium|0
KFDK|FDK|Frederick|US|US-MD|Frederick Municipal Airport|39.418|-77.374|4|small|0
KFDR|FDR|Frederick|US|US-OK|Frederick Regional Airport|34.352|-98.984|5|small|0
KFDW||Winnsboro|US|US-SC|Fairfield County Airport|34.315|-81.109|5|small|0
KFDY|FDY|Findlay|US|US-OH|Findlay Airport|41.014|-83.669|4|medium|0
KFEP|FEP|Freeport|US|US-IL|Albertus Airport|42.246|-89.582|5|small|0
KFET|FET|Fremont|US|US-NE|Fremont Municipal Airport|41.450|-96.523|4|small|0
KFEW||Cheyenne|US|US-WY|Francis E Warren Air Force Base|41.133|-104.867|7|heliport|0
KFFA|FFA|Kill Devil Hills|US|US-NC|First Flight Airport|36.018|-75.671|4|small|0
KFFC||Peachtree City|US|US-GA|Peachtree City Falcon Field|33.357|-84.572|5|small|0
KFFL|FFL|Fairfield|US|US-IA|Fairfield Municipal Airport|41.053|-91.980|5|small|0
KFFM|FFM|Fergus Falls|US|US-MN|Fergus Falls Municipal Airport - Einar Mickelson Field|46.284|-96.157|4|small|0
KFFO|FFO|Dayton|US|US-OH|Wright-Patterson Air Force Base|39.826|-84.048|6|medium|0
KFFT|FFT|Frankfort|US|US-KY|Capital City Airport|38.182|-84.907|5|small|0
KFFX||Fremont|US|US-MI|Fremont Municipal Airport|43.437|-85.997|5|small|0
KFFZ|MSC|Mesa|US|US-AZ|Falcon Field|33.461|-111.728|6|small|0
KFGX||Flemingsburg|US|US-KY|Fleming Mason Airport|38.542|-83.743|4|small|0
KFHB||Fernandina Beach|US|US-FL|Fernandina Beach Municipal Airport|30.612|-81.461|5|small|0
KFHR|FRD|Friday Harbor|US|US-WA|Friday Harbor Airport|48.524|-123.025|5|medium|1
KFHU|FHU|Fort Huachuca / Sierra Vista|US|US-AZ|Sierra Vista Municipal Airport / Libby Army Air Field|31.587|-110.348|5|medium|0
KFIG||Clearfield|US|US-PA|Clearfield Lawrence Airport|41.049|-78.415|5|small|0
KFIN||Palm Coast|US|US-FL|Flagler Executive Airport|29.467|-81.206|5|small|0
KFIT||Fitchburg|US|US-MA|Fitchburg Municipal Airport|42.554|-71.759|5|small|0
KFKA||Preston|US|US-MN|Fillmore County Airport|43.677|-92.180|5|small|0
KFKL|FKL|Franklin|US|US-PA|Venango Regional Airport|41.378|-79.860|4|medium|0
KFKN|FKN|Franklin|US|US-VA|Franklin Regional Airport|36.698|-76.904|4|small|0
KFKR||Frankfort|US|US-IN|Frankfort Clinton County Regional Airport|40.273|-86.562|5|small|0
KFKS||Frankfort|US|US-MI|Frankfort Dow Memorial Field|44.625|-86.201|5|small|0
KFLD|FLD|Fond du Lac|US|US-WI|Fond du Lac County Airport|43.771|-88.488|5|small|0
KFLG|FLG|Flagstaff|US|US-AZ|Flagstaff Pulliam Airport|35.140|-111.670|4|medium|1
KFLL|FLL|Fort Lauderdale|US|US-FL|Fort Lauderdale Hollywood International Airport|26.073|-80.153|5|large|1
KFLO|FLO|Florence|US|US-SC|Florence Regional Airport|34.185|-79.724|3|medium|1
KFLP|FLP|Flippin|US|US-AR|Marion County Regional Airport|36.291|-92.590|6|small|0
KFLV|FLV|Fort Leavenworth|US|US-KS|Sherman Army Air Field|39.368|-94.915|9|small|0
KFLY||Colorado Springs|US|US-CO|Meadow Lake Airport|38.946|-104.570|7|small|0
KFME|FME|Fort Meade(Odenton)|US|US-MD|Fort Meade Executive Airport|39.085|-76.759|6|medium|0
KFMH|FMH|Falmouth|US|US-MA|Cape Cod Coast Guard Air Station|41.658|-70.522|5|small|0
KFMM||Fort Morgan|US|US-CO|Fort Morgan Municipal Airport|40.336|-103.804|4|small|0
KFMN|FMN|Farmington|US|US-NM|Four Corners Regional Airport|36.741|-108.230|2|medium|0
KFMY|FMY|Fort Myers|US|US-FL|Page Field|26.587|-81.863|3|medium|0
KFNB||Falls City|US|US-NE|Brenner Field|40.079|-95.592|3|small|0
KFNL|FNL|Loveland|US|US-CO|Northern Colorado Regional Airport|40.450|-105.011|3|medium|0
KFNT|FNT|Flint|US|US-MI|Bishop International Airport|42.969|-83.743|4|medium|1
KFOA||Flora|US|US-IL|Flora Municipal Airport|38.665|-88.453|6|small|0
KFOD|FOD|Fort Dodge|US|US-IA|Fort Dodge Regional Airport|42.553|-94.191|4|medium|1
KFOE|FOE|Topeka|US|US-KS|Topeka Regional Airport|38.951|-95.664|7|medium|0
KFOK|FOK|Westhampton Beach|US|US-NY|Francis S Gabreski Airport|40.844|-72.632|4|small|0
KFOM|FIL|Fillmore|US|US-UT|Fillmore Municipal Airport|38.958|-112.363|5|small|0
KFOT||Fortuna|US|US-CA|Rohnerville Airport|40.554|-124.133|5|small|0
KFOZ||Bigfork|US|US-MN|Bigfork Municipal Airport|47.784|-93.651|4|small|0
KFPK||Charlotte|US|US-MI|Fitch H Beach Airport|42.575|-84.811|6|small|0
KFPR|FPR|Fort Pierce|US|US-FL|Treasure Coast International Airport|27.495|-80.368|5|medium|0
KFPY|FPY|Perry|US|US-FL|Perry-Foley Airport|30.069|-83.581|4|small|0
KFQD||Rutherfordton|US|US-NC|Rutherford County Marchman Field|35.428|-81.935|4|small|0
KFRG|FRG|East Farmingdale|US|US-NY|Republic Airport|40.729|-73.414|5|medium|0
KFRH|FRH|French Lick|US|US-IN|French Lick Municipal Airport|38.506|-86.637|5|small|0
KFRI|FRI|Fort Riley (Junction City)|US|US-KS|Marshall Army Air Field|39.053|-96.764|7|medium|0
KFRM|FRM|Fairmont|US|US-MN|Fairmont Municipal Airport|43.644|-94.416|4|small|0
KFRR|FRR|Front Royal|US|US-VA|Front Royal Warren County Airport|38.917|-78.254|5|small|0
KFSD|FSD|Sioux Falls|US|US-SD|Sioux Falls Regional Airport|43.585|-96.741|3|medium|1
KFSE||Fosston|US|US-MN|Fosston Municipal Airport-Anderson Field|47.593|-95.773|6|small|0
KFSI|FSI|Fort Sill|US|US-OK|Henry Post Army Air Field|34.650|-98.402|6|medium|0
KFSK|FSK|Fort Scott|US|US-KS|Fort Scott Municipal Airport|37.798|-94.769|5|small|0
KFSM|FSM|Fort Smith|US|US-AR|Fort Smith Regional Airport|35.337|-94.367|3|medium|1
KFSO||Swanton|US|US-VT|Franklin County State Airport|44.940|-73.098|4|small|0
KFST|FST|Fort Stockton|US|US-TX|Fort Stockton Pecos County Airport|30.916|-102.916|3|medium|0
KFSW|FMS|Fort Madison|US|US-IA|Fort Madison Municipal Airport|40.659|-91.328|6|small|0
KFTK|FTK|Fort Knox|US|US-KY|Godman Army Air Field|37.907|-85.972|5|medium|0
KFTW|FTW|Fort Worth|US|US-TX|Fort Worth Meacham International Airport|32.820|-97.361|5|medium|1
KFTY|FTY|Atlanta|US|US-GA|Fulton County Airport Brown Field|33.779|-84.521|6|medium|0
KFUL|FUL|Fullerton|US|US-CA|Fullerton Municipal Airport|33.872|-117.980|6|small|0
KFVE|WFK|Frenchville|US|US-ME|Northern Aroostook Regional Airport|47.285|-68.313|4|small|0
KFVX||Farmville|US|US-VA|Farmville Regional Airport|37.357|-78.438|4|small|0
KFWA|FWA|Fort Wayne|US|US-IN|Fort Wayne International Airport|40.979|-85.194|2|medium|1
KFWB||Branson West|US|US-MO|Branson West Airport|36.698|-93.402|4|small|0
KFWC||Fairfield|US|US-IL|Fairfield Municipal Airport|38.379|-88.413|5|small|0
KFWN||Sussex|US|US-NJ|Sussex Airport|41.200|-74.623|5|small|0
KFWS||Fort Worth|US|US-TX|Fort Worth Spinks Airport|32.565|-97.308|5|small|0
KFXE|FXE|Fort Lauderdale|US|US-FL|Fort Lauderdale Executive Airport|26.197|-80.171|6|medium|0
KFXY|FXY|Forest City|US|US-IA|Forest City Municipal Airport|43.235|-93.624|6|small|0
KFYE||Somerville|US|US-TN|Fayette County Airport|35.208|-89.395|6|small|0
KFYG||Washington|US|US-MO|Washington Regional Airport|38.588|-90.994|5|small|0
KFYJ||Shacklefords|US|US-VA|Middle Peninsula Regional Airport|37.521|-76.763|5|small|0
KFYM|FYM|Fayetteville|US|US-TN|Fayetteville Municipal Airport|35.060|-86.564|5|small|0
KFYV|FYV|Fayetteville|US|US-AR|Drake Field|36.005|-94.170|4|medium|0
KFZG||Fitzgerald|US|US-GA|Fitzgerald Municipal Airport|31.684|-83.271|5|small|0
KFZY||Fulton|US|US-NY|Oswego County Airport|43.351|-76.388|5|small|0
KGAD|GAD|Gadsden|US|US-AL|Northeast Alabama Regional Airport|33.973|-86.089|4|small|0
KGAF||Grafton|US|US-ND|Hutson Field|48.405|-97.371|5|small|0
KGAG|GAG|Gage|US|US-OK|Gage Heibeck Airport|36.296|-99.776|3|small|0
KGAI|GAI|Gaithersburg|US|US-MD|Montgomery County Airpark|39.168|-77.166|5|small|0
KGAO||Galliano|US|US-LA|South Lafourche Leonard Miller Jr Airport|29.441|-90.261|4|small|0
KGBD|GBD|Great Bend|US|US-KS|Great Bend Municipal Airport|38.344|-98.859|4|small|0
KGBG|GBG|Galesburg|US|US-IL|Galesburg Regional HW Timmons  Airport|40.938|-90.431|5|small|0
KGCC|GCC|Gillette|US|US-WY|Northeast Wyoming Regional Airport|44.349|-105.539|3|medium|1
KGCD|JDA|John Day|US|US-OR|Grant County Regional Airport / Ogilvie Field|44.404|-118.963|3|small|0
KGCK|GCK|Garden City|US|US-KS|Garden City Regional Airport|37.928|-100.724|3|medium|1
KGCM||Claremore|US|US-OK|Claremore Regional Airport|36.293|-95.480|5|small|0
KGCN|GCN|Grand Canyon - Tusayan|US|US-AZ|Grand Canyon National Park Airport|35.952|-112.147|3|medium|1
KGCY|GCY|Greeneville|US|US-TN|Greeneville Municipal Airport|36.196|-82.811|5|small|0
KGDA||Marion|US|US-KY|Marion-Crittenden County James C Johnson Regional Airport|37.336|-88.110|4|small|0
KGDB||Granite Falls|US|US-MN|Granite Falls Municipal Airport / Lenzen-Roe Memorial Field|44.753|-95.556|7|small|0
KGDJ||Granbury|US|US-TX|Granbury Regional Airport|32.442|-97.824|5|small|0
KGDK||Dayton|US|US-OH|Greene County/Lewis A. Jackson Regional Airport|39.691|-83.993|5|small|0
KGDP||Dell City|US|US-TX|Dell City Municipal Airport|31.948|-105.192|3|small|0
KGDV|GDV|Glendive|US|US-MT|Dawson Community Airport|47.138|-104.807|3|medium|1
KGED|GED|Georgetown|US|US-DE|Delaware Coastal Airport|38.689|-75.359|4|small|0
KGEG|GEG|Spokane|US|US-WA|Spokane International Airport|47.620|-117.534|1|large|1
KGEU||Glendale|US|US-AZ|Glendale Municipal Airport|33.527|-112.295|7|small|0
KGEV||Jefferson|US|US-NC|Ashe County Airport|36.432|-81.419|4|small|0
KGEY|GEY|Greybull|US|US-WY|South Big Horn County Airport|44.517|-108.083|4|small|0
KGEZ||Shelbyville|US|US-IN|Shelbyville Municipal Airport|39.586|-85.804|5|small|0
KGFA|GFA|Great Falls|US|US-MT|Malmstrom Air Force Base|47.505|-111.187|6|heliport|0
KGFK|GFK|Grand Forks|US|US-ND|Grand Forks International Airport|47.949|-97.176|3|medium|1
KGFL|GFL|Glens Falls|US|US-NY|Floyd Bennett Memorial Airport|43.341|-73.610|4|medium|0
KGGE|GGE|Georgetown|US|US-SC|Georgetown County Airport|33.312|-79.320|4|small|0
KGGF||Grant|US|US-NE|Grant Municipal Airport|40.869|-101.733|6|small|0
KGGG|GGG|Longview|US|US-TX|East Texas Regional Airport|32.384|-94.712|3|medium|1
KGGI||Grinnell|US|US-IA|Grinnell Regional Airport|41.710|-92.736|5|small|0
KGGP||Logansport|US|US-IN|Logansport Cass County Airport|40.711|-86.375|5|small|0
KGGW|GGW|Glasgow|US|US-MT|Glasgow Valley County Airport Wokal Field|48.213|-106.615|1|medium|1
KGHG||Marshfield|US|US-MA|Marshfield Municipal George Harlow Field|42.098|-70.673|5|small|0
KGHW||Glenwood|US|US-MN|Glenwood Municipal Airport|45.644|-95.320|6|small|0
KGIC|IDH|Grangeville|US|US-ID|Idaho County Airport|45.943|-116.123|5|small|0
KGIF|GIF|Winter Haven|US|US-FL|Winter Haven Regional Airport - Gilbert Field|28.063|-81.753|4|small|0
KGJT|GJT|Grand Junction|US|US-CO|Grand Junction Regional Airport|39.127|-108.529|2|medium|1
KGKJ|MEJ|Meadville|US|US-PA|Port Meadville Airport|41.626|-80.215|4|small|0
KGKT|GKT|Sevierville|US|US-TN|Gatlinburg-Pigeon Forge Airport|35.858|-83.529|5|small|0
KGKY||Arlington|US|US-TX|Arlington Municipal Airport|32.664|-97.094|6|small|0
KGLD|GLD|Goodland|US|US-KS|Goodland Municipal Airport|39.371|-101.700|2|medium|0
KGLE|GLE|Gainesville|US|US-TX|Gainesville Municipal Airport|33.651|-97.197|4|small|0
KGLH|GLH|Greenville|US|US-MS|Mid Delta Regional Airport|33.483|-90.986|4|medium|1
KGLR|GLR|Gaylord|US|US-MI|Gaylord Regional Airport|45.014|-84.704|5|small|0
KGLS|GLS|Galveston|US|US-TX|Scholes International At Galveston Airport|29.265|-94.860|4|medium|0
KGLW|GLW|Glasgow|US|US-KY|Glasgow Municipal Airport|37.032|-85.954|5|small|0
KGLY||Clinton|US|US-MO|Clinton Memorial Airport|38.357|-93.684|5|small|0
KGMJ||Grove|US|US-OK|Grove Regional Airport|36.607|-94.739|4|small|0
KGMU|GMU|Greenville|US|US-SC|Greenville Downtown Airport|34.848|-82.350|6|medium|0
KGNB||Granby|US|US-CO|Granby Grand County Airport|40.090|-105.917|5|small|0
KGNC||Seminole|US|US-TX|Gaines County Airport|32.677|-102.650|4|small|0
KGNF||Grenada|US|US-MS|Grenada Municipal Airport|33.833|-89.798|4|small|0
KGNG|GNG|Gooding|US|US-ID|Gooding Municipal Airport|42.917|-114.765|4|small|0
KGNT|GNT|Grants|US|US-NM|Grants-Milan Municipal Airport|35.167|-107.902|4|small|0
KGNV|GNV|Gainesville|US|US-FL|Gainesville Regional Airport|29.690|-82.272|3|medium|1
KGOK|GOK|Guthrie|US|US-OK|Guthrie-Edmond Regional Airport|35.850|-97.416|5|small|0
KGON|GON|Groton|US|US-CT|Groton New London Airport|41.330|-72.045|5|medium|0
KGOO||Grass Valley|US|US-CA|Nevada County Airport|39.224|-121.003|5|small|0
KGOP||Gatesville|US|US-TX|Gatesville Municipal Airport|31.421|-97.797|5|small|0
KGOV||Grayling|US|US-MI|Grayling Army Air Field|44.680|-84.729|5|small|0
KGPC||Greencastle|US|US-IN|Putnam County Airport|39.633|-86.814|4|small|0
KGPH||Excelsior Springs|US|US-MO|Midwest National Air Center Airport|39.333|-94.310|5|small|0
KGPI|FCA|Kalispell|US|US-MT|Glacier Park International Airport|48.311|-114.256|3|medium|1
KGPM||Grand Prairie|US|US-TX|Grand Prairie Municipal Airport|32.699|-97.047|7|small|0
KGPT|GPT|Gulfport|US|US-MS|Gulfport Biloxi International Airport|30.406|-89.070|6|medium|1
KGPZ|GPZ|Grand Rapids|US|US-MN|Grand Rapids Itasca Co-Gordon Newstrom field|47.211|-93.510|5|small|0
KGRB|GRB|Green Bay|US|US-WI|Austin Straubel International Airport|44.483|-88.131|2|medium|1
KGRD|GRD|Greenwood|US|US-SC|Greenwood County Airport|34.249|-82.159|4|small|0
KGRE|GRE|Greenville|US|US-IL|Greenville Airport|38.837|-89.377|9|small|0
KGRF|GRF|Joint Base Lewis McChord|US|US-WA|Gray Army Air Field|47.079|-122.581|6|medium|0
KGRI|GRI|Grand Island|US|US-NE|Central Nebraska Regional Airport|40.967|-98.310|2|medium|1
KGRK|GRK|Fort Cavazos|US|US-TX|Killeen Regional Airport / Robert Gray Army Airfield|31.067|-97.829|3|medium|1
KGRN|GRN|Gordon|US|US-NE|Gordon Municipal Airport|42.806|-102.175|5|small|0
KGRR|GRR|Grand Rapids|US|US-MI|Gerald R. Ford International Airport|42.881|-85.523|2|large|1
KGSB|GSB|Goldsboro|US|US-NC|Seymour Johnson Air Force Base|35.339|-77.961|4|medium|0
KGSH|GSH|Goshen|US|US-IN|Goshen Municipal Airport|41.526|-85.793|4|small|0
KGSO|GSO|Greensboro|US|US-NC|Piedmont Triad International Airport|36.099|-79.937|1|large|1
KGSP|GSP|Greenville/Greer/Spartanburg|US|US-SC|Greenville-Spartanburg International Airport|34.896|-82.219|4|medium|1
KGTB||Fort Drum|US|US-NY|Wheeler Sack Army Air Field|44.056|-75.719|5|medium|0
KGTF|GTF|Great Falls|US|US-MT|Great Falls International Airport|47.482|-111.371|3|medium|1
KGTR|GTR|Columbus/W Point/Starkville|US|US-MS|Golden Triangle Regional Airport|33.450|-88.591|6|medium|1
KGTU||Georgetown|US|US-TX|Georgetown Executive Airport at Johnny Gantt Field|30.678|-97.679|4|small|0
KGUC|GUC|Gunnison|US|US-CO|Gunnison Crested Butte Regional Airport|38.535|-106.935|3|medium|1
KGUP|GUP|Gallup|US|US-NM|Gallup Municipal Airport|35.512|-108.788|3|medium|1
KGUR||Guernsey|US|US-WY|Camp Guernsey Airport|42.260|-104.728|5|small|0
KGUS|GUS|Peru|US|US-IN|Grissom Air Reserve Base|40.648|-86.152|6|medium|0
KGUY|GUY|Guymon|US|US-OK|Guymon Municipal Airport|36.685|-101.508|5|medium|0
KGVE|GVE|Gordonsville|US|US-VA|Gordonsville Municipal Airport|38.156|-78.166|6|small|0
KGVL|GVL|Gainesville|US|US-GA|Lee Gilmer Memorial Airport|34.273|-83.830|4|small|0
KGVQ||Batavia|US|US-NY|Genesee County Airport|43.032|-78.168|5|small|0
KGVT|GVT|Greenville|US|US-TX|Majors Airport|33.068|-96.065|4|small|0
KGWB||Auburn|US|US-IN|De Kalb County Airport|41.307|-85.064|5|small|0
KGWO|GWO|Greenwood|US|US-MS|Greenwood–Leflore Airport|33.495|-90.088|3|medium|0
KGWR||Gwinner|US|US-ND|Gwinner Roger Melroe Field|46.219|-97.643|4|small|0
KGWW||Pikeville|US|US-NC|Wayne Executive Jetport|35.461|-77.965|6|small|0
KGXF||Gila Bend|US|US-AZ|Gila Bend Air Force Auxiliary Airport|32.888|-112.720|3|small|0
KGXY|GXY|Greeley|US|US-CO|Greeley–Weld County Airport|40.437|-104.633|5|small|0
KGYB||Giddings|US|US-TX|Giddings-Lee County Airport|30.169|-96.980|5|small|0
KGYH|GDC|Greenville|US|US-SC|Donaldson Field Airport|34.758|-82.376|5|small|0
KGYI|PNX|Denison|US|US-TX|North Texas Regional Airport Perrin Field|33.714|-96.674|5|medium|0
KGYL||Glencoe|US|US-MN|Glencoe Municipal Airport|44.756|-94.081|5|small|0
KGYR|GYR|Goodyear|US|US-AZ|Phoenix Goodyear Airport|33.423|-112.376|6|small|0
KGYY|GYY|Gary|US|US-IN|Gary/Chicago International Airport|41.617|-87.413|6|medium|1
KGZH||Evergreen|US|US-AL|Evergreen Regional Airport/Middleton Field|31.416|-87.044|4|small|0
KGZL||Stigler|US|US-OK|Stigler Regional Airport|35.289|-95.094|6|small|0
KGZN||Cisco|US|US-TX|Gregory M. Simmons Memorial Airport|32.367|-99.024|5|small|0
KGZS||Pulaski|US|US-TN|Abernathy Field|35.154|-87.057|5|small|0
KH71||Pryor|US|US-OK|Mid America Industrial Airport|36.225|-95.330|7|small|0
KHAE||Hannibal|US|US-MO|Hannibal Regional Airport|39.724|-91.444|5|small|0
KHAF|HAF|Half Moon Bay|US|US-CA|Half Moon Bay Airport|37.513|-122.501|5|small|0
KHAI|HAI|Three Rivers|US|US-MI|Three Rivers Municipal Dr Haines Airport|41.960|-85.593|6|small|0
KHAO|HAO|Hamilton|US|US-OH|Butler Co Regional Airport - Hogan Field|39.364|-84.522|5|small|0
KHBE||Nineveh|US|US-IN|Himsel Army Airfield|39.339|-86.030|6|small|0
KHBG|HBG|Hattiesburg|US|US-MS|Hattiesburg Bobby L Chain Municipal Airport|31.265|-89.253|5|medium|0
KHBI||Asheboro|US|US-NC|Asheboro Regional Airport|35.654|-79.895|5|small|0
KHBR|HBR|Hobart|US|US-OK|Hobart Regional Airport|34.991|-99.051|3|medium|0
KHBV||Hebbronville|US|US-TX|Jim Hogg County Airport|27.350|-98.737|4|small|0
KHCD||Hutchinson|US|US-MN|Hutchinson Municipal Butler Field|44.860|-94.382|6|small|0
KHCO||Hallock|US|US-MN|Hallock Municipal Airport|48.753|-96.943|5|small|0
KHCR||Heber|US|US-UT|Heber Valley Airport|40.482|-111.429|5|small|0
KHDC||Hammond|US|US-LA|Hammond Northshore Regional Airport|30.522|-90.418|5|small|0
KHDE|HDE|Holdrege|US|US-NE|Brewster Field|40.452|-99.337|5|small|0
KHDL||Headland|US|US-AL|Headland Municipal Airport|31.364|-85.312|6|small|0
KHDN|HDN|Hayden|US|US-CO|Yampa Valley Airport|40.481|-107.218|6|medium|1
KHDO||Hondo|US|US-TX|South Texas Regional Airport at Hondo|29.360|-99.177|4|small|0
KHEF|MNZ|Manassas|US|US-VA|Washington Manassas Harry P. Davis Field|38.723|-77.515|5|medium|0
KHEG||Jacksonville|US|US-FL|Herlong Airport|30.278|-81.806|7|small|0
KHEI||Hettinger|US|US-ND|Hettinger Municipal Airport|46.015|-102.656|4|small|0
KHEQ||Holyoke|US|US-CO|Holyoke Airport|40.569|-102.273|4|small|0
KHEY|HEY|Fort Rucker Ozark|US|US-AL|Hanchey Army (Fort Rucker) Heliport|31.346|-85.654|6|heliport|0
KHEZ|HEZ|Natchez|US|US-MS|Natchez–Adams County Airport / Hardy-Anders Field|31.615|-91.297|4|small|0
KHFD|HFD|Hartford|US|US-CT|Hartford Brainard Airport|41.737|-72.649|5|medium|0
KHFF|HFF|Hoffman|US|US-NC|Mackall Army Air Field|35.036|-79.499|5|small|0
KHFJ||Pierce City|US|US-MO|Monett Regional Airport|36.906|-94.013|5|small|0
KHFY||Indianapolis|US|US-IN|Indy South Greenwood Airport|39.628|-86.088|6|small|0
KHGR|HGR|Hagerstown|US|US-MD|Hagerstown Regional Richard A Henson Field|39.709|-77.728|5|medium|1
KHGT|HGT|Jolon|US|US-CA|Tusi (Hunter Liggett) Army Heliport|35.993|-121.237|9|heliport|0
KHHF||Canadian|US|US-TX|Hemphill County Airport|35.895|-100.404|4|small|0
KHHG||Huntington|US|US-IN|Huntington Municipal Airport|40.853|-85.457|6|small|0
KHHR|HHR|Hawthorne|US|US-CA|Jack Northrop Field Hawthorne Municipal Airport|33.923|-118.335|6|medium|1
KHHW|HUJ|Hugo|US|US-OK|Stan Stamper Municipal Airport|34.035|-95.542|4|small|0
KHIB|HIB|Hibbing|US|US-MN|Range Regional Airport|47.385|-92.837|4|medium|1
KHIE|HIE|Whitefield|US|US-NH|Mount Washington Regional Airport|44.368|-71.546|6|small|0
KHIF|HIF|Ogden|US|US-UT|Hill Air Force Base|41.124|-111.973|7|medium|0
KHII|HII|Lake Havasu City|US|US-AZ|Lake Havasu City Airport|34.571|-114.358|5|medium|1
KHIO|HIO|Portland|US|US-OR|Portland Hillsboro Airport|45.540|-122.950|6|medium|0
KHJH||Hebron|US|US-NE|Hebron Municipal Airport|40.152|-97.584|4|small|0
KHJO||Hanford|US|US-CA|Hanford Municipal Airport|36.317|-119.628|6|small|0
KHKA|HKA|Blytheville|US|US-AR|Blytheville Municipal Airport|35.940|-89.831|5|small|0
KHKS|HKS|Jackson|US|US-MS|Hawkins Field|32.334|-90.222|6|small|0
KHKY|HKY|Hickory|US|US-NC|Hickory Regional Airport|35.741|-81.390|4|medium|0
KHLB|HLB|Batesville|US|US-IN|Batesville Airport|39.343|-85.258|4|small|0
KHLC|HLC|Hill City|US|US-KS|Hill City Municipal Airport|39.379|-99.831|3|small|0
KHLG|HLG|Wheeling|US|US-WV|Wheeling Ohio County Airport|40.175|-80.646|4|medium|0
KHLN|HLN|Helena|US|US-MT|Helena Regional Airport|46.607|-111.983|1|medium|1
KHLR|HLR|Fort Cavazos (Killeen)|US|US-TX|Hood Army Air Field|31.139|-97.715|6|heliport|0
KHLX||Hillsville|US|US-VA|Twin County Airport|36.766|-80.824|4|small|0
KHMN|HMN|Alamogordo|US|US-NM|Holloman Air Force Base|32.853|-106.107|7|medium|0
KHMP||Hampton|US|US-GA|Atlanta Speedway Airport|33.390|-84.331|6|small|0
KHMT|HMT|Hemet|US|US-CA|Hemet Ryan Airport|33.734|-117.023|5|small|0
KHMZ||Bedford|US|US-PA|Bedford County Airport|40.086|-78.513|5|small|0
KHNB|HNB|Huntingburg|US|US-IN|Huntingburg Airport|38.249|-86.954|5|small|0
KHND|HSH|Las Vegas|US|US-NV|Henderson Executive Airport|35.973|-115.134|6|small|0
KHNR||Harlan|US|US-IA|Harlan Municipal Airport|41.584|-95.340|5|small|0
KHNZ||Oxford|US|US-NC|Henderson Oxford Airport|36.362|-78.529|5|small|0
KHOB|HOB|Hobbs|US|US-NM|Lea County Regional Airport|32.688|-103.217|3|medium|1
KHOE||Homerville|US|US-GA|Homerville Airport|31.056|-82.774|4|small|0
KHON|HON|Huron|US|US-SD|Huron Regional Airport|44.385|-98.228|1|medium|0
KHOP|HOP|Fort Campbell|US|US-KY|Campbell Army Airfield (Fort Campbell)|36.674|-87.490|4|medium|0
KHOT|HOT|Hot Springs|US|US-AR|Memorial Field Airport|34.479|-93.096|4|medium|1
KHOU|HOU|Houston|US|US-TX|William P. Hobby Airport|29.645|-95.277|5|large|1
KHPN|HPN|White Plains|US|US-NY|Westchester County Airport|41.067|-73.708|5|medium|1
KHPT|HPT|Hampton|US|US-IA|Hampton Municipal Airport|42.724|-93.226|5|small|0
KHQG||Hugoton|US|US-KS|Hugoton Municipal Airport|37.163|-101.371|5|small|0
KHQM|HQM|Hoquiam|US|US-WA|Bowerman Airport|46.971|-123.937|3|medium|0
KHQU||Thomson|US|US-GA|Thomson-McDuffie County Airport|33.530|-82.517|4|small|0
KHQZ||Mesquite|US|US-TX|Mesquite Metro Airport|32.747|-96.530|6|small|0
KHRF||Hamilton|US|US-MT|Ravalli County Airport|46.251|-114.126|4|small|0
KHRI|HES|Hermiston|US|US-OR|Hermiston Municipal Airport|45.828|-119.259|5|small|0
KHRJ||Erwin|US|US-NC|Harnett Regional Jetport Airport|35.379|-78.733|4|small|0
KHRL|HRL|Harlingen|US|US-TX|Valley International Airport|26.229|-97.654|5|medium|1
KHRO|HRO|Harrison|US|US-AR|Boone County Airport|36.262|-93.155|3|medium|1
KHRT||Mary Esther|US|US-FL|Hurlburt Field|30.428|-86.689|6|medium|0
KHRX||Hereford|US|US-TX|Hereford Municipal Airport|34.858|-102.326|4|small|0
KHSA||Bay St Louis|US|US-MS|Stennis International Airport|30.368|-89.455|5|small|0
KHSB|HSB|Harrisburg|US|US-IL|Harrisburg-Raleigh Airport|37.811|-88.550|5|small|0
KHSD||Oklahoma City|US|US-OK|Sundance Airpark|35.602|-97.706|6|small|0
KHSE|HNC|Hatteras|US|US-NC|Billy Mitchell Airport|35.233|-75.618|1|small|0
KHSG|THP|Thermopolis|US|US-WY|Hot Springs County Airport|43.714|-108.390|5|small|0
KHSI|HSI|Hastings|US|US-NE|Hastings Municipal Airport|40.605|-98.428|5|small|0
KHSP|HSP|Hot Springs|US|US-VA|Ingalls Field|37.951|-79.834|4|small|0
KHSR||Hot Springs|US|US-SD|Hot Springs Municipal Airport|43.367|-103.391|5|small|0
KHST|HST|Homestead|US|US-FL|Homestead Air Reserve Base|25.489|-80.384|4|medium|0
KHSV|HSV|Huntsville|US|US-AL|Huntsville International Airport|34.636|-86.774|3|medium|1
KHTH|HTH|Hawthorne|US|US-NV|Hawthorne Industrial Airport|38.544|-118.634|3|small|0
KHTL|HTL|Houghton Lake|US|US-MI|Roscommon County - Blodgett Memorial Airport|44.360|-84.671|4|small|0
KHTS|HTS|Huntington|US|US-WV|Tri-State Airport / Milton J. Ferguson Field|38.367|-82.558|3|medium|1
KHUA|HUA|Redstone Arsnl Huntsville|US|US-AL|Redstone Army Air Field|34.679|-86.685|7|medium|0
KHUF|HUF|Terre Haute|US|US-IN|Terre Haute Regional Airport, Hulman Field|39.452|-87.308|3|medium|0
KHUL|HUL|Houlton|US|US-ME|Houlton International Airport|46.123|-67.792|4|medium|0
KHUM|HUM|Houma|US|US-LA|Houma Terrebonne Airport|29.566|-90.660|5|small|0
KHUT|HUT|Hutchinson|US|US-KS|Hutchinson Municipal Airport|38.065|-97.861|4|medium|0
KHVE|HVE|Hanksville|US|US-UT|Hanksville Airport|38.418|-110.704|3|small|0
KHVN|HVN|New Haven|US|US-CT|Tweed New Haven Airport|41.263|-72.888|6|medium|1
KHVR|HVR|Havre|US|US-MT|Havre City County Airport|48.541|-109.763|2|medium|1
KHVS|HVS|Hartsville|US|US-SC|Hartsville Regional Airport|34.403|-80.119|5|small|0
KHWD|HWD|Hayward|US|US-CA|Hayward Executive Airport|37.659|-122.122|6|small|0
KHWO|HWO|Hollywood|US|US-FL|North Perry Airport|26.001|-80.241|6|medium|0
KHWV|WSH|Shirley|US|US-NY|Brookhaven Calabro Airport|40.822|-72.869|6|small|0
KHWY||Midland|US|US-VA|Warrenton Fauquier Airport|38.586|-77.711|6|small|0
KHXD|HHH|Hilton Head Island|US|US-SC|Hilton Head Airport|32.224|-80.698|5|medium|1
KHYA|HYA|Hyannis|US|US-MA|Cape Cod Gateway Airport|41.669|-70.280|6|medium|1
KHYI||San Marcos|US|US-TX|San Marcos Regional Airport|29.893|-97.863|4|medium|0
KHYR|HYR|Hayward|US|US-WI|Sawyer County Airport|46.025|-91.444|4|medium|0
KHYS|HYS|Hays|US|US-KS|Hays Regional Airport|38.845|-99.273|5|medium|1
KHYW||Conway|US|US-SC|Conway Horry County Airport|33.828|-79.122|5|small|0
KHYX||Saginaw|US|US-MI|Saginaw County H.W. Browne Airport|43.433|-83.862|6|small|0
KHZD||Huntingdon|US|US-TN|Carroll County Airport|36.089|-88.463|5|small|0
KHZE||Hazen|US|US-ND|Mercer County Regional Airport|47.290|-101.581|5|small|0
KHZL|HZL|Hazleton|US|US-PA|Hazleton Municipal Airport|40.987|-75.995|5|small|0
KHZR||New Roads|US|US-LA|False River Regional Airport|30.718|-91.479|5|small|0
KHZX||Mc Gregor|US|US-MN|Isedor Iverson Airport|46.619|-93.310|6|small|0
KHZY|JFN|Ashtabula|US|US-OH|Northeast Ohio Regional Airport|41.778|-80.696|4|medium|0
KI16||Pineville|US|US-WV|Kee Field|37.600|-81.559|5|small|0
KI23||Washington Court House|US|US-OH|Fayette County Airport|39.570|-83.421|5|small|0
KI35||Baxter|US|US-KY|Tucker Guthrie Memorial Airport|36.859|-83.359|5|small|0
KI63||Mount Sterling|US|US-IL|Mount Sterling Municipal Airport|39.987|-90.804|5|small|0
KI67||Harrison|US|US-OH|Cincinnati West Airport|39.259|-84.774|6|small|0
KI69||Batavia|US|US-OH|Clermont County Airport|39.078|-84.210|5|small|0
KI74||Urbana|US|US-OH|Grimes Field|40.133|-83.753|6|small|0
KI75||Osceola|US|US-IA|Osceola Municipal Airport|41.052|-93.690|5|small|0
KI93||Hardinsburg|US|US-KY|Breckinridge County Airport|37.785|-86.441|5|small|0
KI95||Kenton|US|US-OH|Hardin County Airport|40.611|-83.644|6|small|0
KIAB|IAB|Wichita|US|US-KS|McConnell Air Force Base|37.622|-97.268|7|medium|0
KIAD|IAD|Dulles|US|US-VA|Washington Dulles International Airport|38.944|-77.456|1|large|1
KIAG|IAG|Niagara Falls|US|US-NY|Niagara Falls International Airport|43.107|-78.946|5|medium|1
KIAH|IAH|Houston|US|US-TX|George Bush Intercontinental Airport|29.984|-95.341|2|large|1
KIBM||Kimball|US|US-NE|Kimball Municipal Robert E Arraj Field|41.188|-103.677|5|small|0
KICL|ICL|Clarinda|US|US-IA|Schenck Field|40.722|-95.026|4|small|0
KICR||Winner|US|US-SD|Winner Regional Airport|43.390|-99.842|4|small|0
KICT|ICT|Wichita|US|US-KS|Wichita Dwight D. Eisenhower National Airport|37.650|-97.429|2|medium|1
KIDA|IDA|Idaho Falls|US|US-ID|Idaho Falls Regional Airport|43.515|-112.071|4|medium|1
KIDI|IDI|Indiana|US|US-PA|Indiana County–Jimmy Stewart Airport|40.631|-79.102|4|small|0
KIDL||Indianola|US|US-MS|Indianola Municipal Airport|33.486|-90.679|9|small|0
KIDP|IDP|Independence|US|US-KS|Independence Municipal Airport|37.158|-95.778|6|small|0
KIEN|XPR|Pine Ridge|US|US-SD|Pine Ridge Airport|43.021|-102.506|4|small|0
KIER||Natchitoches|US|US-LA|Natchitoches Regional Airport|31.736|-93.099|4|small|0
KIFA|IFA|Iowa Falls|US|US-IA|Iowa Falls Municipal Airport|42.471|-93.270|5|small|0
KIFP|IFP|Bullhead City|US|US-AZ|Laughlin Bullhead International Airport|35.155|-114.559|5|medium|0
KIGM|IGM|Kingman|US|US-AZ|Kingman Airport|35.259|-113.938|3|medium|0
KIGQ||Chicago|US|US-IL|Lansing Municipal Airport|41.535|-87.530|5|small|0
KIIB||Independence|US|US-IA|Independence Municipal Airport|42.457|-91.948|6|small|0
KIIY||Washington|US|US-GA|Washington Wilkes County Airport|33.779|-82.816|5|small|0
KIJD||North Windham|US|US-CT|Windham Airport|41.744|-72.180|5|small|0
KIJX|IJX|Jacksonville|US|US-IL|Jacksonville Municipal Airport|39.775|-90.238|5|small|0
KIKG||Kingsville|US|US-TX|Kleberg County Airport|27.551|-98.031|6|small|0
KIKK|IKK|Kankakee|US|US-IL|Greater Kankakee Airport|41.071|-87.846|4|medium|0
KIKV||Ankeny|US|US-IA|Ankeny Regional Airport|41.691|-93.566|5|small|0
KIKW||Midland|US|US-MI|Jack Barstow Airport|43.663|-84.259|6|small|0
KILE|ILE|Killeen|US|US-TX|Skylark Field|31.086|-97.687|6|small|0
KILG|ILG|Wilmington|US|US-DE|Wilmington Airport|39.679|-75.606|5|medium|1
KILM|ILM|Wilmington|US|US-NC|Wilmington International Airport|34.272|-77.905|2|medium|1
KILN|ILN|Wilmington|US|US-OH|Wilmington Airpark|39.428|-83.792|4|medium|0
KIML|IML|Imperial|US|US-NE|Imperial Municipal Airport|40.509|-101.621|3|small|0
KIMM|IMM|Immokalee|US|US-FL|Immokalee Regional Airport|26.428|-81.404|5|small|0
KIMS|MDN|Madison|US|US-IN|Madison Regional Airport|38.759|-85.466|4|small|0
KIMT|IMT|Kingsford|US|US-MI|Ford Airport|45.819|-88.115|4|medium|1
KIND|IND|Indianapolis|US|US-IN|Indianapolis International Airport|39.717|-86.294|2|large|1
KINF||Inverness|US|US-FL|Inverness Airport|28.804|-82.318|5|small|0
KINJ||Hillsboro|US|US-TX|Hillsboro Municipal Airport|32.084|-97.097|5|small|0
KINK|INK|Wink|US|US-TX|Winkler County Airport|31.780|-103.201|4|medium|0
KINL|INL|International Falls|US|US-MN|Falls International Airport|48.566|-93.403|1|medium|1
KINS|INS|Indian Springs|US|US-NV|Creech Air Force Base|36.587|-115.673|6|small|0
KINT|INT|Winston Salem|US|US-NC|Smith Reynolds Airport|36.134|-80.222|6|medium|0
KINW|INW|Winslow|US|US-AZ|Winslow Lindbergh Regional Airport|35.022|-110.723|2|medium|0
KIOB||Mount Sterling|US|US-KY|Mount Sterling Montgomery County Airport|38.058|-83.980|4|small|0
KIOW|IOW|Iowa City|US|US-IA|Iowa City Municipal Airport|41.639|-91.547|5|small|0
KIPJ||Lincolnton|US|US-NC|Lincolnton Lincoln County Regional Airport|35.483|-81.161|5|small|0
KIPL|IPL|Imperial|US|US-CA|Imperial County Airport|32.835|-115.574|3|medium|1
KIPT|IPT|Williamsport|US|US-PA|Williamsport Regional Airport|41.242|-76.922|2|medium|1
KIRK|IRK|Kirksville|US|US-MO|Kirksville Regional Airport|40.093|-92.545|3|medium|1
KIRS|IRS|Sturgis|US|US-MI|Kirsch Municipal Airport|41.813|-85.439|5|small|0
KISM|ISM|Orlando|US|US-FL|Kissimmee Gateway Airport|28.290|-81.437|5|medium|0
KISO|ISO|Kinston|US|US-NC|Kinston Regional Jetport At Stallings Field|35.331|-77.609|5|medium|0
KISP|ISP|Islip|US|US-NY|Long Island MacArthur Airport|40.796|-73.102|5|medium|1
KISQ|ISQ|Manistique|US|US-MI|Schoolcraft County Airport|45.975|-86.172|4|small|0
KISW|ISW|Wisconsin Rapids|US|US-WI|Alexander Field South Wood County Airport|44.360|-89.839|5|small|0
KITH|ITH|Ithaca|US|US-NY|Ithaca Tompkins Regional Airport|42.491|-76.458|5|medium|1
KITR||Burlington|US|US-CO|Kit Carson County Airport|39.242|-102.285|4|small|0
KIUA|IUA|Ontario County IDA|US|US-NY|Canandaigua Airport|42.909|-77.325|5|small|0
KIWA|AZA|Mesa|US|US-AZ|Mesa Gateway Airport|33.308|-111.655|5|medium|1
KIWD|IWD|Ironwood|US|US-MI|Gogebic Iron County Airport|46.525|-90.132|3|small|1
KIWI|ISS|Wiscasset|US|US-ME|Wiscasset Airport|43.961|-69.713|6|small|0
KIWS|IWS|Houston|US|US-TX|West Houston Airport|29.818|-95.673|9|small|0
KIXA||Halifax|US|US-NC|Halifax-Northampton Regional Airport|36.330|-77.635|4|small|0
KIXD|JCI|New Century|US|US-KS|New Century AirCenter Airport|38.831|-94.890|5|small|0
KIYA||Abbeville|US|US-LA|Abbeville Chris Crusta Memorial Airport|29.976|-92.084|6|small|0
KIYK|IYK|Inyokern|US|US-CA|Inyokern Airport|35.659|-117.830|6|small|0
KIZA|SQA|Santa Ynez|US|US-CA|Santa Ynez Airport|34.607|-120.076|5|small|0
KIZG|FRY|Fryeburg|US|US-ME|Eastern Slopes Regional Airport|43.991|-70.948|4|small|0
KJAC|JAC|Jackson|US|US-WY|Jackson Hole Airport|43.607|-110.738|3|medium|1
KJAN|JAN|Jackson|US|US-MS|Jackson-Medgar Wiley Evers International Airport|32.311|-90.076|2|medium|1
KJAQ||Jackson|US|US-CA|Westover Field Amador County Airport|38.377|-120.794|5|small|0
KJAS|JAS|Jasper|US|US-TX|Jasper County Airport Bell Field|30.886|-94.035|4|small|0
KJAU||Jacksboro|US|US-TN|Campbell County Airport  - Colonel Tommy C Stiner Airfield|36.334|-84.163|5|small|0
KJAX|JAX|Jacksonville|US|US-FL|Jacksonville International Airport|30.492|-81.688|1|large|1
KJBR|JBR|Jonesboro|US|US-AR|Jonesboro Municipal Airport|35.832|-90.646|5|medium|1
KJCA||Jefferson|US|US-GA|Jackson County Airport|34.174|-83.561|5|small|0
KJCT|JCT|Junction|US|US-TX|Kimble County Airport|30.511|-99.763|3|medium|0
KJDD||Mineola|US|US-TX|Wood County Airport - Collins Field|32.742|-95.496|5|small|0
KJDN|JDN|Jordan|US|US-MT|Jordan Airport|47.329|-106.953|3|small|0
KJEF|JEF|Jefferson City|US|US-MO|Jefferson City Memorial Airport|38.591|-92.156|5|small|0
KJER||Jerome|US|US-ID|Jerome County Airport|42.727|-114.457|5|small|0
KJES||Jesup|US|US-GA|Jesup Wayne County Airport|31.554|-81.882|5|small|0
KJFK|JFK|New York|US|US-NY|John F. Kennedy International Airport|40.639|-73.779|0|large|1
KJFX||Jasper|US|US-AL|Walker County Airport Bevill Field|33.902|-87.314|5|small|0
KJFZ||Cedar Bluff|US|US-VA|Tazewell County Airport|37.064|-81.798|5|small|0
KJGG||Williamsburg|US|US-VA|Williamsburg Jamestown Airport|37.239|-76.716|6|small|0
KJHN||Johnson City|US|US-KS|Stanton County Municipal Airport|37.583|-101.733|5|small|0
KJHW|JHW|Jamestown|US|US-NY|Chautauqua County-Jamestown Airport|42.154|-79.254|4|medium|0
KJKA|GUF|Gulf Shores|US|US-AL|Jack Edwards National Airport|30.291|-87.672|5|small|0
KJKJ||Moorhead|US|US-MN|Moorhead Municipal Airport|46.839|-96.664|6|small|0
KJKL||Jackson|US|US-KY|Julian Carroll Airport|37.594|-83.317|3|medium|0
KJLN|JLN|Joplin|US|US-MO|Joplin Regional Airport|37.152|-94.498|3|medium|1
KJMR||Mora|US|US-MN|Mora Municipal Airport|45.886|-93.272|4|small|0
KJMS|JMS|Jamestown|US|US-ND|Jamestown Regional Airport|46.930|-98.678|3|medium|1
KJNX||Smithfield|US|US-NC|Johnston Regional Airport|35.541|-78.390|5|medium|0
KJOT|JOT|Joliet|US|US-IL|Joliet Regional Airport|41.518|-88.175|6|small|0
KJPX|HTO|East Hampton|US|US-NY|Town of East Hampton Airport|40.960|-72.251|5|small|0
KJQF|USA|Concord|US|US-NC|Concord-Padgett Regional Airport|35.388|-80.709|5|medium|1
KJRB|JRB|New York|US|US-NY|Downtown Skyport Heliport|40.701|-74.009|7|heliport|0
KJRO||Jackson|US|US-OH|James A Rhodes Airport|38.981|-82.578|5|small|0
KJSO|JKV|Jacksonville|US|US-TX|Cherokee County Airport|31.869|-95.217|5|small|0
KJST|JST|Johnstown|US|US-PA|John Murtha Johnstown Cambria County Airport|40.316|-78.834|3|medium|1
KJSV||Sallisaw|US|US-OK|Sallisaw Municipal Airport|35.438|-94.803|5|small|0
KJSY||Joseph|US|US-OR|Joseph State Airport|45.360|-117.254|4|small|0
KJTC||Springerville|US|US-AZ|Springerville Municipal Airport|34.131|-109.310|5|small|0
KJVL|JVL|Janesville|US|US-WI|Southern Wisconsin Regional Airport|42.620|-89.042|4|small|0
KJVW||Raymond|US|US-MS|John Bell Williams Airport|32.303|-90.409|5|small|0
KJVY||Jeffersonville|US|US-IN|Clark Regional Airport|38.365|-85.738|6|small|0
KJWG||Watonga|US|US-OK|Watonga Regional Airport|35.865|-98.421|5|small|0
KJWN||Nashville|US|US-TN|John C Tune Airport|36.182|-86.887|6|small|0
KJWY||Midlothian/Waxahachie|US|US-TX|Mid-Way Regional Airport|32.459|-96.912|5|medium|0
KJXI||Gilmer|US|US-TX|Fox Stephens Field Gilmer Municipal Airport|32.699|-94.949|5|small|0
KJXN|JXN|Jackson|US|US-MI|Jackson County Airport/Reynolds Field|42.261|-84.463|3|medium|0
KJYG||St James|US|US-MN|St James Municipal Airport|43.986|-94.558|5|small|0
KJYL||Sylvania|US|US-GA|Plantation Airpark|32.645|-81.597|5|small|0
KJYM||Hillsdale|US|US-MI|Hillsdale Municipal Airport|41.921|-84.586|5|small|0
KJYO||Leesburg|US|US-VA|Leesburg Executive Airport|39.078|-77.558|6|small|0
KJYR||York|US|US-NE|York Municipal Airport|40.897|-97.623|5|small|0
KJZI||Johns Island|US|US-SC|Charleston Executive Airport|32.698|-80.006|5|small|0
KJZP||Jasper|US|US-GA|Pickens County Airport|34.453|-84.457|5|small|0
KK62||Falmouth|US|US-KY|Gene Snyder Airport|38.704|-84.392|5|small|0
KK82||Smith Center|US|US-KS|Smith Center Municipal Airport|39.762|-98.794|4|small|0
KK88||Iola|US|US-KS|Allen County Airport|37.870|-95.386|5|small|0
KKLS|KLS|Kelso|US|US-WA|Southwest Washington Regional Airport|46.118|-122.898|5|medium|0
KKNB|KNB|Kanab|US|US-UT|Kanab Municipal Airport|37.011|-112.531|4|small|0
KKY8||Lewisport|US|US-KY|Hancock County-Ron Lewis Field|37.953|-86.857|5|small|0
KL35|RBF|Big Bear|US|US-CA|Big Bear City Airport|34.264|-116.856|4|small|0
KL52||Oceano|US|US-CA|Oceano County Airport|35.101|-120.622|6|small|0
KLAA|LAA|Lamar|US|US-CO|Southeast Colorado Regional Airport|38.066|-102.691|4|medium|0
KLAF|LAF|West Lafayette|US|US-IN|Purdue University Airport|40.413|-86.939|3|medium|1
KLAL|LAL|Lakeland|US|US-FL|Lakeland Linder International Airport|27.989|-82.021|6|medium|1
KLAM|LAM|Los Alamos|US|US-NM|Los Alamos Airport|35.880|-106.269|5|small|0
KLAN|LAN|Lansing|US|US-MI|Capital Region International Airport|42.778|-84.586|4|medium|1
KLAR|LAR|Laramie|US|US-WY|Laramie Regional Airport|41.312|-105.675|4|medium|1
KLAS|LAS|Las Vegas|US|US-NV|Harry Reid International Airport|36.083|-115.152|1|large|1
KLAW|LAW|Lawton|US|US-OK|Lawton Fort Sill Regional Airport|34.568|-98.417|4|medium|1
KLAX|LAX|Los Angeles|US|US-CA|Los Angeles International Airport|33.943|-118.408|0|large|1
KLBB|LBB|Lubbock|US|US-TX|Lubbock Preston Smith International Airport|33.664|-101.823|2|medium|1
KLBE|LBE|Latrobe|US|US-PA|Arnold Palmer Regional Airport|40.276|-79.405|4|medium|1
KLBF|LBF|North Platte|US|US-NE|North Platte Regional Airport Lee Bird Field|41.126|-100.684|1|medium|1
KLBL|LBL|Liberal|US|US-KS|Liberal Mid-America Regional Airport|37.044|-100.960|4|medium|1
KLBO||Lebanon|US|US-MO|Floyd W. Jones Lebanon Airport|37.648|-92.652|5|small|0
KLBR||Clarksville|US|US-TX|Clarksville Red River City-J D Trissell Field|33.593|-95.064|5|small|0
KLBT|LBT|Lumberton|US|US-NC|Lumberton Regional Airport|34.611|-79.059|4|medium|0
KLBX|LJN|Angleton|US|US-TX|Texas Gulf Coast Regional Airport|29.109|-95.462|4|medium|0
KLCG||Wayne|US|US-NE|Wayne Municipal Airport / Stan Morris Field|42.242|-96.981|5|small|0
KLCH|LCH|Lake Charles|US|US-LA|Lake Charles Regional Airport|30.126|-93.223|1|medium|1
KLCI|LCI|Laconia / Gilford|US|US-NH|Laconia Municipal Airport|43.573|-71.419|5|small|0
KLCK|LCK|Columbus|US|US-OH|Rickenbacker International Airport|39.814|-82.928|6|medium|1
KLCQ|LCQ|Lake City|US|US-FL|Lake City Gateway Airport|30.182|-82.577|4|small|0
KLDJ|LDJ|Linden|US|US-NJ|Linden Airport|40.617|-74.245|7|small|0
KLDM|LDM|Ludington|US|US-MI|Mason County Airport|43.963|-86.408|5|small|0
KLEB|LEB|Lebanon|US|US-NH|Lebanon Municipal Airport|43.626|-72.304|3|medium|1
KLEE|LEE|Leesburg|US|US-FL|Leesburg International Airport|28.823|-81.809|4|medium|0
KLEM|LEM|Lemmon|US|US-SD|Lemmon Municipal Airport|45.919|-102.106|9|small|0
KLEW|LEW|Auburn/Lewiston|US|US-ME|Auburn Lewiston Municipal Airport|44.049|-70.284|5|small|0
KLEX|LEX|Lexington|US|US-KY|Blue Grass Airport|38.035|-84.607|3|medium|1
KLFI|LFI|Hampton|US|US-VA|Langley Air Force Base|37.083|-76.360|6|medium|0
KLFK|LFK|Lufkin|US|US-TX|Angelina County Airport|31.234|-94.750|3|medium|0
KLFT|LFT|Lafayette|US|US-LA|Lafayette Regional Airport|30.205|-91.988|3|medium|1
KLGA|LGA|New York|US|US-NY|LaGuardia Airport|40.777|-73.873|6|large|1
KLGB|LGB|Long Beach|US|US-CA|Long Beach International Airport|33.817|-118.150|5|large|1
KLGC|LGC|LaGrange|US|US-GA|LaGrange Callaway Airport|33.009|-85.074|4|small|0
KLGD|LGD|La Grande|US|US-OR|La Grande/Union County Airport|45.290|-118.007|4|small|0
KLGF|LGF|Yuma Proving Ground(Yuma)|US|US-AZ|Laguna Army Airfield|32.861|-114.396|5|small|0
KLGU|LGU|Logan|US|US-UT|Logan-Cache Airport|41.791|-111.852|3|medium|0
KLHB||Hearne|US|US-TX|Hearne Municipal Airport|30.872|-96.622|5|small|0
KLHM||Lincoln|US|US-CA|Lincoln Regional Karl Harder Field|38.909|-121.351|5|small|0
KLHQ||Lancaster|US|US-OH|Fairfield County Airport|39.756|-82.657|5|small|0
KLHV|LHV|Lock Haven|US|US-PA|William T. Piper Memorial Airport|41.136|-77.422|9|small|0
KLHW|LIY|Hinesville|US|US-GA|MidCoast Regional Airport at Wright Army Airfield|31.891|-81.561|5|small|0
KLHX||La Junta|US|US-CO|La Junta Municipal Airport|38.050|-103.509|3|small|0
KLHZ|LFN|Louisburg|US|US-NC|Triangle North Executive Airport|36.023|-78.330|5|small|0
KLIC|LIC|Limon|US|US-CO|Limon Municipal Airport|39.275|-103.666|3|small|0
KLIT|LIT|Little Rock|US|US-AR|Bill & Hillary Clinton National Airport/Adams Field|34.729|-92.224|1|medium|1
KLJF||Litchfield|US|US-MN|Litchfield Municipal Airport|45.097|-94.507|5|small|0
KLKR||Lancaster|US|US-SC|Lancaster County-Mc Whirter Field|34.723|-80.855|4|small|0
KLKU|LOW|Louisa|US|US-VA|Louisa County Airport / Freeman Field|38.010|-77.970|5|small|0
KLKV|LKV|Lakeview|US|US-OR|Lake County Airport|42.161|-120.399|3|small|0
KLLJ|CHL|Challis|US|US-ID|Challis Airport|44.523|-114.218|3|small|0
KLLN||Levelland|US|US-TX|Levelland Municipal Airport|33.553|-102.372|4|small|0
KLLQ||Monticello|US|US-AR|Monticello Municipal Ellis Field|33.639|-91.751|4|medium|0
KLLR||Little River|US|US-CA|Little River Airport|39.262|-123.754|4|small|0
KLMO||Longmont|US|US-CO|Vance Brand Airport|40.164|-105.163|5|small|0
KLMT|LMT|Klamath Falls|US|US-OR|Crater Lake-Klamath Regional Airport|42.156|-121.733|4|medium|0
KLNA|LNA|West Palm Beach|US|US-FL|Palm Beach County Park Airport|26.593|-80.085|6|small|0
KLNC||Lancaster|US|US-TX|Lancaster Airport|32.578|-96.717|6|small|0
KLND|LND|Lander|US|US-WY|Hunt Field|42.815|-108.730|2|medium|0
KLNK|LNK|Lincoln|US|US-NE|Lincoln Airport|40.845|-96.762|3|medium|1
KLNL||Land O' Lakes|US|US-WI|Kings Land O' Lakes Airport|46.154|-89.212|5|small|0
KLNN|LNN|Willoughby|US|US-OH|Lake County Executive Airport|41.684|-81.390|6|small|0
KLNP|LNP|Wise|US|US-VA|Lonesome Pine Airport|36.987|-82.530|4|small|0
KLNQ||Buras|US|US-LA|Boothville Heliport|29.354|-89.437|3|heliport|0
KLNR|LNR|Spring Green|US|US-WI|Tri-County Regional Airport|43.210|-90.181|4|small|0
KLNS|LNS|Lancaster|US|US-PA|Lancaster Airport|40.122|-76.296|5|medium|1
KLOL|LOL|Lovelock|US|US-NV|Derby Field|40.066|-118.565|3|medium|0
KLOM|BBX|Philadelphia|US|US-PA|Wings Field|40.138|-75.265|6|small|0
KLOR|LOR|Fort Rucker Ozark|US|US-AL|Lowe AHP (Fort Rucker) Heliport|31.356|-85.751|7|heliport|0
KLOT|LOT|Chicago/Romeoville|US|US-IL|Lewis University Airport|41.607|-88.096|5|small|0
KLOU|LOU|Louisville|US|US-KY|Bowman Field|38.228|-85.664|6|medium|0
KLOZ|LOZ|London|US|US-KY|London-Corbin Airport/Magee Field|37.082|-84.085|3|medium|0
KLPC|LPC|Lompoc|US|US-CA|Lompoc Airport|34.666|-120.468|4|small|0
KLPR||Lorain/Elyria|US|US-OH|Lorain County Regional Airport|41.344|-82.178|5|small|0
KLQK|LQK|Pickens|US|US-SC|Pickens County Airport|34.810|-82.703|5|small|0
KLQR||Larned|US|US-KS|Larned Pawnee County Airport|38.209|-99.086|7|small|0
KLRD|LRD|Laredo|US|US-TX|Laredo International Airport|27.544|-99.462|3|medium|1
KLRF|LRF|Jacksonville|US|US-AR|Little Rock Air Force Base|34.917|-92.150|5|medium|0
KLRJ|LRJ|Le Mars|US|US-IA|Le Mars Municipal Airport|42.778|-96.194|5|small|0
KLRO||Mount Pleasant|US|US-SC|Mount Pleasant Regional Airport Faison Field|32.898|-79.783|6|small|0
KLRU|LRU|Las Cruces|US|US-NM|Las Cruces International Airport|32.289|-106.922|5|medium|1
KLRY||Harrisonville|US|US-MO|Lawrence Smith Memorial Airport|38.610|-94.344|5|small|0
KLSB|LSB|Lordsburg|US|US-NM|Lordsburg Municipal Airport|32.333|-108.692|4|small|0
KLSE|LSE|La Crosse|US|US-WI|La Crosse Regional Airport|43.879|-91.257|3|medium|1
KLSF|LSF|Fort Benning|US|US-GA|Lawson Army Air Field|32.333|-84.988|5|medium|0
KLSK|LSK|Lusk|US|US-WY|Lusk Municipal Airport|42.754|-104.405|5|small|0
KLSV|LSV|Las Vegas|US|US-NV|Nellis Air Force Base|36.236|-115.034|6|medium|0
KLTS|LTS|Altus|US|US-OK|Altus Air Force Base|34.667|-99.267|7|medium|0
KLUA||Luray|US|US-VA|Luray Caverns Airport|38.667|-78.501|5|small|0
KLUD||Decatur|US|US-TX|Decatur Municipal Airport|33.255|-97.581|5|small|0
KLUF|LUF|Glendale|US|US-AZ|Luke Air Force Base|33.535|-112.383|5|medium|0
KLUG||Lewisburg|US|US-TN|Ellington Airport|35.507|-86.804|5|small|0
KLUK|LUK|Cincinnati|US|US-OH|Cincinnati Municipal Airport Lunken Field|39.102|-84.419|6|medium|1
KLUL|LUL|Laurel|US|US-MS|Hesler Noble Field|31.673|-89.172|5|small|0
KLUM||Menomonie|US|US-WI|Menomonie Municipal Score Field|44.892|-91.868|5|small|0
KLUV||Lamesa|US|US-TX|Lamesa Municipal Airport|32.756|-101.920|4|small|0
KLUX||Laurens|US|US-SC|Laurens County Airport|34.507|-81.947|5|small|0
KLVJ||Houston|US|US-TX|Pearland Regional Airport|29.521|-95.242|6|small|0
KLVK|LVK|Livermore|US|US-CA|Livermore Municipal Airport|37.693|-121.820|5|small|0
KLVL|LVL|Lawrenceville|US|US-VA|Brunswick Municipal Airport|36.774|-77.794|6|small|0
KLVM|LVM|Livingston|US|US-MT|Mission Field|45.699|-110.448|4|medium|0
KLVN||Minneapolis|US|US-MN|Airlake Airport|44.628|-93.228|5|small|0
KLVS|LVS|Las Vegas|US|US-NM|Las Vegas Municipal Airport|35.654|-105.142|4|medium|0
KLWA||South Haven|US|US-MI|South Haven Area Regional Airport|42.351|-86.256|5|small|0
KLWB|LWB|Lewisburg|US|US-WV|Greenbrier Valley Airport|37.858|-80.400|4|medium|1
KLWC|LWC|Lawrence|US|US-KS|Lawrence Municipal Airport|39.011|-95.217|5|small|0
KLWD||Lamoni|US|US-IA|Lamoni Municipal Airport|40.633|-93.902|3|small|0
KLWM|LWM|Lawrence|US|US-MA|Lawrence Municipal Airport|42.717|-71.123|6|medium|0
KLWS|LWS|Lewiston|US|US-ID|Lewiston Nez Perce County Airport|46.375|-117.015|3|medium|1
KLWT|LWT|Lewistown|US|US-MT|Lewistown Municipal Airport|47.048|-109.466|3|medium|0
KLWV|LWV|Lawrenceville|US|US-IL|Lawrenceville Vincennes International Airport|38.764|-87.605|5|small|0
KLXL||Little Falls|US|US-MN|Little Falls-Morrison County-Lindbergh field|45.950|-94.347|5|small|0
KLXN|LXN|Lexington|US|US-NE|Jim Kelly Field|40.791|-99.777|5|small|0
KLXT||Lee's Summit|US|US-MO|Lee's Summit Municipal Airport|38.960|-94.371|5|small|0
KLXV|LXV|Leadville|US|US-CO|Lake County Airport|39.220|-106.317|5|small|0
KLXY||Mexia|US|US-TX|Mexia Limestone County Airport|31.640|-96.515|5|small|0
KLYH|LYH|Lynchburg|US|US-VA|Lynchburg Regional Airport - Preston Glenn Field|37.327|-79.200|4|medium|1
KLYO|LYO|Lyons|US|US-KS|Lyons-Rice County Municipal Airport|38.339|-98.229|5|small|0
KLYV||Luverne|US|US-MN|Quentin Aanenson Airfield - Luverne Municipal Airport|43.616|-96.218|5|small|0
KLZU|LZU|Lawrenceville|US|US-GA|Gwinnett County Briscoe Field|33.978|-83.962|5|small|0
KLZZ||Lampasas|US|US-TX|Lampasas Airport|31.106|-98.196|5|small|0
KM01||Memphis|US|US-TN|General Dewitt Spain Airport|35.201|-90.054|6|small|0
KM04||Covington|US|US-TN|Covington Municipal Airport|35.583|-89.587|5|small|0
KM08||Bolivar|US|US-TN|William L. Whitehurst Field|35.215|-89.043|4|small|0
KM19||Newport|US|US-AR|Newport Regional Airport|35.638|-91.176|5|small|0
KM21||Greenville|US|US-KY|Muhlenberg County Airport|37.226|-87.157|5|small|0
KM25||Mayfield|US|US-KY|Mayfield Graves County Airport|36.769|-88.585|6|small|0
KM30||Metropolis|US|US-IL|Metropolis Municipal Airport|37.182|-88.751|6|small|0
KM40||Aberdeen|US|US-MS|Monroe County Airport|33.874|-88.490|5|small|0
KM46||Colstrip|US|US-MT|Colstrip Airport|45.853|-106.709|4|small|0
KM54||Lebanon|US|US-TN|Lebanon Municipal Airport|36.190|-86.316|5|small|0
KM75|MLK|Malta|US|US-MT|Malta Airport|48.367|-107.919|4|small|0
KM91||Springfield|US|US-TN|Springfield Robertson County Airport|36.537|-86.921|4|small|0
KMAE|MAE|Madera|US|US-CA|Madera Municipal Airport|36.989|-120.112|5|small|0
KMAF|MAF|Midland|US|US-TX|Midland International Air and Space Port|31.942|-102.202|1|medium|1
KMAI||Marianna|US|US-FL|Marianna Municipal Airport|30.838|-85.182|4|small|0
KMAN||Nampa|US|US-ID|Nampa Municipal Airport|43.581|-116.523|6|small|0
KMAO||Mullins|US|US-SC|Marion County Airport|34.181|-79.335|5|small|0
KMAW|MAW|Malden|US|US-MO|Malden Regional Airport|36.601|-89.992|5|small|0
KMBG|MBG|Mobridge|US|US-SD|Mobridge Municipal Airport|45.547|-100.408|3|medium|0
KMBL|MBL|Manistee|US|US-MI|Manistee County Blacker Airport|44.273|-86.246|4|small|1
KMBO|DXE|Madison|US|US-MS|Bruce Campbell Field|32.439|-90.103|6|small|0
KMBS|MBS|Freeland|US|US-MI|MBS International Airport|43.533|-84.083|3|medium|1
KMBT||Murfreesboro|US|US-TN|City of Murfreesboro Airport|35.877|-86.378|5|small|0
KMBY|MBY|Moberly|US|US-MO|Omar N Bradley Airport|39.464|-92.428|4|small|0
KMCB|MCB|McComb|US|US-MS|McComb-Pike County Airport / John E Lewis Field|31.178|-90.472|3|medium|0
KMCC|MCC|Sacramento|US|US-CA|McClellan Airfield|38.668|-121.401|6|medium|0
KMCD|MCD|Mackinac Island|US|US-MI|Mackinac Island Airport|45.865|-84.637|5|small|0
KMCE|MCE|Merced|US|US-CA|Merced Regional Macready Field|37.285|-120.514|4|medium|1
KMCF|MCF|Tampa|US|US-FL|MacDill Air Force Base|27.849|-82.521|6|medium|0
KMCI|MCI|Kansas City|US|US-MO|Kansas City International Airport|39.302|-94.714|1|large|1
KMCK|MCK|McCook|US|US-NE|McCook Ben Nelson Regional Airport|40.208|-100.593|4|medium|1
KMCN|MCN|Macon|US|US-GA|Middle Georgia Regional Airport|32.693|-83.649|3|medium|1
KMCO|MCO|Orlando|US|US-FL|Orlando International Airport|28.429|-81.309|3|large|1
KMCW|MCW|Mason City|US|US-IA|Mason City Municipal Airport|43.160|-93.330|3|medium|1
KMCX||Monticello|US|US-IN|White County Airport|40.709|-86.767|5|small|0
KMDD|MDD|Midland|US|US-TX|Midland Airpark|32.036|-102.101|6|small|0
KMDH|MDH|Murphysboro|US|US-IL|Southern Illinois Airport|37.778|-89.252|4|medium|0
KMDQ||Huntsville|US|US-AL|Madison County Executive Airport-Tom Sharp Jr Field|34.861|-86.558|5|small|0
KMDS|XMD|Madison|US|US-SD|Madison Municipal Airport|44.016|-97.086|5|small|0
KMDT|MDT|Harrisburg|US|US-PA|Harrisburg International Airport|40.193|-76.762|3|large|1
KMDW|MDW|Chicago|US|US-IL|Chicago Midway International Airport|41.786|-87.752|5|large|1
KMDZ|MDF|Medford|US|US-WI|Taylor County Airport|45.101|-90.303|4|small|0
KMEB|MXE|Maxton|US|US-NC|Laurinburg Maxton Airport|34.792|-79.366|5|small|0
KMEI|MEI|Meridian|US|US-MS|Key Field / Meridian Regional Airport|32.333|-88.752|3|medium|1
KMEM|MEM|Memphis|US|US-TN|Frederick W. Smith International Airport|35.044|-89.976|2|large|1
KMER|MER|Merced|US|US-CA|Castle Airport|37.381|-120.568|6|medium|0
KMEV|MEV|Minden|US|US-NV|Minden-Tahoe Airport|39.000|-119.751|6|small|0
KMEZ|UMZ|Mena|US|US-AR|Mena Intermountain Municipal Airport|34.545|-94.203|5|small|0
KMFD|MFD|Mansfield|US|US-OH|Mansfield Lahm Regional Airport|40.821|-82.517|4|medium|0
KMFE|MFE|McAllen|US|US-TX|McAllen Miller International Airport|26.176|-98.238|4|medium|1
KMFI|MFI|Marshfield|US|US-WI|Marshfield Municipal Airport|44.637|-90.189|5|small|0
KMFR|MFR|Medford|US|US-OR|Rogue Valley International-Medford Airport|42.374|-122.873|2|medium|1
KMFV|MFV|Melfa|US|US-VA|Accomack County Airport|37.647|-75.761|4|small|0
KMGC|MGC|Michigan City|US|US-IN|Michigan City Municipal Airport|41.703|-86.821|5|medium|1
KMGE|MGE|Marietta|US|US-GA|Dobbins Air Reserve Base|33.915|-84.516|5|medium|0
KMGG||Maple Lake|US|US-MN|Maple Lake Municipal Airport|45.236|-93.986|6|small|0
KMGJ|MGJ|Montgomery|US|US-NY|Orange County Airport|41.510|-74.265|5|small|0
KMGM|MGM|Montgomery|US|US-AL|Montgomery Regional (Dannelly Field) Airport|32.301|-86.394|3|medium|1
KMGN||Harbor Springs|US|US-MI|Harbor Springs Airport|45.426|-84.913|6|small|0
KMGR|MGR|Moultrie|US|US-GA|Moultrie Municipal Airport|31.085|-83.803|4|small|0
KMGW|MGW|Morgantown|US|US-WV|Morgantown Municipal Airport Walter L. (Bill) Hart Field|39.643|-79.918|3|medium|1
KMGY|MGY|Dayton|US|US-OH|Dayton-Wright Brothers Airport|39.589|-84.225|5|small|0
KMHE|MHE|Mitchell|US|US-SD|Mitchell Municipal Airport|43.775|-98.039|4|small|0
KMHK|MHK|Manhattan|US|US-KS|Manhattan Regional Airport|39.141|-96.671|4|medium|1
KMHL|MHL|Marshall|US|US-MO|Marshall Memorial Municipal Airport|39.096|-93.203|5|small|0
KMHP||Metter|US|US-GA|Metter Municipal Airport|32.374|-82.082|5|small|0
KMHR|MHR|Sacramento|US|US-CA|Sacramento Mather Airport|38.555|-121.298|6|medium|0
KMHT|MHT|Manchester|US|US-NH|Manchester-Boston Regional Airport|42.933|-71.436|5|medium|1
KMHV|MHV|Mojave|US|US-CA|Mojave Air &  Space Port|35.056|-118.145|5|medium|0
KMIA|MIA|Miami|US|US-FL|Miami International Airport|25.796|-80.290|0|large|1
KMIB|MIB|Minot|US|US-ND|Minot Air Force Base|48.416|-101.358|6|medium|0
KMIC|MIC|Minneapolis|US|US-MN|Crystal Airport|45.062|-93.354|5|small|0
KMIE|MIE|Muncie|US|US-IN|Delaware County Johnson Field|40.242|-85.396|3|medium|0
KMIO|MIO|Miami|US|US-OK|Miami Municipal Airport|36.909|-94.887|5|small|0
KMIV|MIV|Millville|US|US-NJ|Millville Municipal Airport|39.368|-75.072|4|medium|0
KMIW|MIW|Marshalltown|US|US-IA|Marshalltown Municipal Airport|42.113|-92.918|4|small|0
KMJD||Picayune|US|US-MS|Picayune Municipal Airport|30.487|-89.651|6|small|0
KMJQ|MJQ|Jackson|US|US-MN|Jackson Municipal Airport|43.650|-94.987|5|small|0
KMJX|MJX|Toms River|US|US-NJ|Ocean County Airport|39.928|-74.292|5|small|0
KMKA||Miller|US|US-SD|Miller Municipal Airport|44.525|-98.958|9|small|0
KMKC|MKC|Kansas City|US|US-MO|Charles B. Wheeler Downtown Airport|39.123|-94.593|6|medium|0
KMKE|MKE|Milwaukee|US|US-WI|General Mitchell International Airport|42.947|-87.897|3|large|1
KMKG|MKG|Muskegon|US|US-MI|Muskegon County Airport|43.169|-86.238|4|medium|1
KMKJ||Rural Retreat|US|US-VA|Mountain Empire Airport|36.895|-81.350|4|small|0
KMKL|MKL|Jackson|US|US-TN|McKellar-Sipes Regional Airport|35.600|-88.916|4|medium|1
KMKN||Comanche|US|US-TX|Comanche County City Airport|31.917|-98.600|5|small|0
KMKO|MKO|Muskogee|US|US-OK|Muskogee-Davis Regional Airport|35.657|-95.367|4|small|0
KMKS||Moncks Corner|US|US-SC|Berkeley County Airport|33.186|-80.036|5|small|0
KMKT|MKT|Mankato|US|US-MN|Mankato Regional Airport|44.225|-93.919|4|small|0
KMKV||Marksville|US|US-LA|Marksville Municipal Airport|31.095|-92.069|5|small|0
KMKY|MRK|Marco Island|US|US-FL|Marco Island Executive Airport|25.995|-81.673|6|small|0
KMLB|MLB|Melbourne|US|US-FL|Melbourne Orlando International Airport|28.102|-80.641|4|medium|1
KMLC|MLC|Mc Alester|US|US-OK|Mc Alester Regional Airport|34.882|-95.784|3|medium|0
KMLD|MLD|Malad City|US|US-ID|Malad City Airport|42.167|-112.297|9|small|0
KMLE|MIQ|Omaha|US|US-NE|Millard Airport|41.196|-96.112|6|small|0
KMLF|MLF|Milford|US|US-UT|Milford Municipal-Ben and Judy Briscoe Field|38.427|-113.012|4|small|0
KMLI|MLI|Moline|US|US-IL|Quad City International Airport|41.449|-90.507|3|medium|1
KMLJ|MLJ|Milledgeville|US|US-GA|Baldwin County Regional Airport|33.154|-83.241|5|small|0
KMLS|MLS|Miles City|US|US-MT|Miles City Airport - Frank Wiley Field|46.427|-105.885|3|medium|0
KMLT|MLT|Millinocket|US|US-ME|Millinocket Municipal Airport|45.648|-68.686|3|small|0
KMLU|MLU|Monroe|US|US-LA|Monroe Regional Airport|32.511|-92.038|3|medium|1
KMMH|MMH|Mammoth Lakes|US|US-CA|Mammoth Yosemite Airport|37.625|-118.843|4|medium|1
KMMI|MMI|Athens|US|US-TN|McMinn County Airport|35.397|-84.563|4|small|0
KMMK||Meriden|US|US-CT|Meriden Markham Municipal Airport|41.509|-72.829|5|small|0
KMML|MML|Marshall|US|US-MN|Southwest Minnesota Regional Airport - Marshall/Ryan Field|44.451|-95.822|5|small|0
KMMT|MMT|Eastover|US|US-SC|Mc Entire Joint National Guard Base|33.921|-80.801|5|medium|0
KMMU|MMU|Morristown|US|US-NJ|Morristown Municipal Airport|40.799|-74.415|6|medium|0
KMMV||McMinnville|US|US-OR|McMinnville Municipal Airport|45.194|-123.136|5|medium|0
KMNE||Minden|US|US-LA|Minden Airport|32.646|-93.298|4|small|0
KMNI||Manning|US|US-SC|Santee Cooper Regional Airport|33.587|-80.209|5|small|0
KMNM|MNM|Menominee|US|US-MI|Menominee–Marinette Twin County Airport|45.127|-87.638|4|small|0
KMNN|MNN|Marion|US|US-OH|Marion Municipal Airport|40.616|-83.063|5|small|0
KMNV||Madisonville|US|US-TN|Monroe County Airport|35.545|-84.380|5|small|0
KMNZ||Hamilton|US|US-TX|Hamilton Municipal Airport|31.666|-98.149|4|small|0
KMOB|MOB|Mobile|US|US-AL|Mobile Regional Airport|30.691|-88.243|1|medium|1
KMOD|MOD|Modesto|US|US-CA|Modesto City Co-Harry Sham Field|37.626|-120.954|3|medium|0
KMOP|MOP|Mount Pleasant|US|US-MI|Mount Pleasant Municipal Airport|43.622|-84.738|5|small|0
KMOR|MOR|Morristown|US|US-TN|Morristown Regional Airport|36.179|-83.376|4|small|0
KMOT|MOT|Minot|US|US-ND|Minot International Airport|48.258|-101.279|3|medium|1
KMOX|MOX|Morris|US|US-MN|Morris Municipal Airport Charlie Schmidt Field|45.566|-95.967|5|small|0
KMPO|MPO|Mount Pocono|US|US-PA|Pocono Mountains Municipal Airport|41.136|-75.380|5|small|0
KMPR|MPR|Mc Pherson|US|US-KS|Mc Pherson Airport|38.352|-97.691|5|small|0
KMPV|MPV|Barre/Montpelier|US|US-VT|Edward F Knapp State Airport|44.203|-72.562|4|medium|0
KMPZ|MPZ|Mount Pleasant|US|US-IA|Mount Pleasant Municipal Airport|40.947|-91.511|5|small|0
KMQB|MQB|Macomb|US|US-IL|Macomb Municipal Airport|40.520|-90.652|5|small|0
KMQI|MEO|Manteo|US|US-NC|Dare County Regional Airport|35.919|-75.696|6|small|0
KMQJ||Indianapolis|US|US-IN|Indianapolis Regional Airport|39.843|-85.897|6|small|0
KMQS|CTH|Coatesville|US|US-PA|Chester County G O Carlson Airport|39.979|-75.866|5|small|0
KMQW|MQW|Mc Rae|US|US-GA|Telfair Wheeler Airport|32.096|-82.880|6|small|0
KMQY|MQY|Smyrna|US|US-TN|Smyrna Airport|36.009|-86.520|6|medium|0
KMRB|MRB|Martinsburg|US|US-WV|Eastern WV Regional Airport/Shepherd Field|39.402|-77.985|3|medium|0
KMRC|MRC|Columbia/Mount Pleasant|US|US-TN|Maury County Airport|35.554|-87.179|3|small|0
KMRF|MRF|Marfa|US|US-TX|Marfa Municipal Airport|30.370|-104.016|2|small|0
KMRH||Beaufort|US|US-NC|Michael J. Smith Field|34.734|-76.661|6|small|0
KMRJ||Mineral Point|US|US-WI|Iowa County Airport|42.887|-90.236|5|small|0
KMRN|MRN|Morganton|US|US-NC|Foothills Regional Airport|35.820|-81.611|5|small|0
KMRT||Marysville|US|US-OH|Union County Airport|40.225|-83.352|5|small|0
KMRY|MRY|Monterey|US|US-CA|Monterey Regional Airport|36.587|-121.844|5|medium|1
KMSL|MSL|Muscle Shoals|US|US-AL|Northwest Alabama Regional Airport|34.745|-87.613|4|medium|1
KMSN|MSN|Madison|US|US-WI|Dane County Regional Truax Field|43.140|-89.338|2|medium|1
KMSO|MSO|Missoula|US|US-MT|Missoula Montana Airport|46.916|-114.091|2|medium|1
KMSP|MSP|Minneapolis|US|US-MN|Minneapolis–Saint Paul International Airport / Wold–Chamberlain Field|44.880|-93.222|1|large|1
KMSS|MSS|Massena|US|US-NY|Massena International Airport Richards Field|44.936|-74.844|3|medium|1
KMSV|MSV|Monticello|US|US-NY|Sullivan County International Airport|41.702|-74.795|4|small|0
KMSY|MSY|New Orleans|US|US-LA|Louis Armstrong New Orleans International Airport|29.993|-90.265|2|large|1
KMTC|MTC|Mount Clemens|US|US-MI|Selfridge Air National Guard Base Airport|42.613|-82.837|5|medium|0
KMTH|MTH|Marathon|US|US-FL|Florida Keys Marathon International Airport|24.726|-81.051|4|medium|0
KMTJ|MTJ|Montrose|US|US-CO|Montrose Regional Airport|38.510|-107.894|4|medium|1
KMTN|MTN|Baltimore|US|US-MD|Martin State Airport|39.326|-76.414|6|medium|0
KMTO|MTO|Mattoon|US|US-IL|Coles County Memorial Airport|39.478|-88.279|4|small|0
KMTP|MTP|Montauk|US|US-NY|Montauk Airport|41.077|-71.921|4|small|1
KMTV||Martinsville|US|US-VA|Blue Ridge Airport|36.631|-80.018|4|small|0
KMTW|MTW|Manitowoc|US|US-WI|Manitowoc County Airport|44.127|-87.682|4|small|0
KMUI|MUI|Fort Indiantown Gap(Annville)|US|US-PA|Muir Army Air Field (Fort Indiantown Gap) Airport|40.435|-76.569|5|medium|0
KMUL|MUL|Moultrie|US|US-GA|Spence Airport|31.142|-83.704|9|small|0
KMUO|MUO|Mountain Home|US|US-ID|Mountain Home Air Force Base|43.044|-115.872|4|medium|0
KMUT|MUT|Muscatine|US|US-IA|Muscatine Municipal Airport|41.368|-91.148|5|small|0
KMVE|MVE|Montevideo|US|US-MN|Montevideo Chippewa County Airport|44.969|-95.710|5|small|0
KMVL|MVL|Morrisville|US|US-VT|Morrisville-Stowe State Airport|44.535|-72.614|5|small|0
KMVN|MVN|Mount Vernon|US|US-IL|Mount Vernon Outland Airport|38.323|-88.859|5|small|0
KMVY|MVY|Martha's Vineyard|US|US-MA|Martha's Vineyard Airport|41.393|-70.614|4|small|1
KMWA|MWA|Marion|US|US-IL|Veterans Airport of Southern Illinois|37.751|-89.017|6|medium|1
KMWC|MWC|Milwaukee|US|US-WI|Lawrence J Timmerman Airport|43.110|-88.034|6|small|0
KMWH|MWH|Moses Lake|US|US-WA|Grant County International Airport|47.208|-119.320|6|medium|0
KMWK||Mount Airy|US|US-NC|Mount Airy Surry County Airport|36.460|-80.553|4|small|0
KMWL|MWL|Mineral Wells|US|US-TX|Mineral Wells Regional Airport|32.782|-98.060|4|medium|1
KMWM|MWM|Windom|US|US-MN|Windom Municipal Airport|43.913|-95.109|5|small|0
KMWN|||US|US-NH|Mount Washington Observatory|44.270|-71.303|5|heliport|0
KMWO|MWO|Middletown|US|US-OH|Middletown Regional Airport|39.531|-84.395|6|small|0
KMXF|MXF|Montgomery|US|US-AL|Maxwell Air Force Base|32.383|-86.366|7|medium|0
KMXO|MXO|Monticello|US|US-IA|Monticello Regional Airport|42.220|-91.163|5|small|0
KMYF|MYF|San Diego|US|US-CA|Montgomery-Gibbs Executive Airport|32.816|-117.140|6|small|0
KMYJ||Mexico|US|US-MO|Mexico Memorial Airport|39.158|-91.818|5|small|0
KMYL|MYL|McCall|US|US-ID|McCall Municipal Airport|44.889|-116.101|3|medium|1
KMYR|MYR|Myrtle Beach|US|US-SC|Myrtle Beach International Airport|33.680|-78.928|3|large|1
KMYV|MYV|Marysville|US|US-CA|Yuba County Airport|39.098|-121.570|6|medium|0
KMYZ||Marysville|US|US-KS|Marysville Municipal Airport|39.856|-96.631|4|small|0
KMZH||Moose Lake|US|US-MN|Moose Lake Carlton County Airport|46.419|-92.805|5|small|0
KMZJ|MZJ|Marana|US|US-AZ|Pinal Airpark|32.511|-111.328|6|small|0
KMZZ|MZZ|Marion|US|US-IN|Marion Municipal Airport|40.490|-85.680|5|small|0
KN03|CTX|Cortland|US|US-NY|Cortland County Chase Field|42.593|-76.215|6|small|0
KN24||Questa|US|US-NM|Questa Municipal Nr 2 Airport|36.800|-105.598|5|small|0
KN38||Wellsboro|US|US-PA|Grand Canyon Regional Airport|41.728|-77.397|5|small|0
KN79||Shamokin|US|US-PA|Northumberland County Airport|40.837|-76.552|6|small|0
KNBC||Beaufort|US|US-SC|Beaufort MCAS - Merritt Field|32.477|-80.723|4|medium|0
KNBG|NBG|New Orleans|US|US-LA|New Orleans NAS JRB/Alvin Callender Field|29.825|-90.035|5|medium|0
KNCA||Jacksonville|US|US-NC|MCAS New River / McCutcheon Field|34.708|-77.440|4|medium|0
KNDZ||Milton|US|US-FL|Whiting Field Naval Air Station South Airport|30.704|-87.023|7|medium|0
KNEL|NEL|Lakehurst|US|US-NJ|Lakehurst Maxfield Field Airport|40.033|-74.353|6|medium|0
KNEN|NEN|Jacksonville|US|US-FL|Whitehouse Naval Outlying Field|30.354|-81.872|6|small|0
KNEW|NEW|New Orleans|US|US-LA|Lakefront Airport|30.042|-90.028|6|medium|0
KNFE||Fentress|US|US-VA|Fentress Naval Auxiliary Landing Field|36.692|-76.135|6|small|0
KNFG||Oceanside|US|US-CA|Camp Pendleton MCAS (Munn Field) Airport|33.301|-117.355|6|medium|0
KNFL|NFL|Fallon|US|US-NV|Fallon Naval Air Station|39.417|-118.701|4|medium|0
KNFW|FWH|Fort Worth|US|US-TX|NAS Fort Worth JRB / Carswell Field|32.769|-97.441|7|medium|0
KNGP|NGP|Corpus Christi|US|US-TX|Naval Air Station Corpus Christi Truax Field|27.693|-97.291|5|medium|0
KNGU|NGU|Norfolk|US|US-VA|Norfolk Naval Station (Chambers Field)|36.938|-76.289|7|medium|0
KNHK|NHK|Patuxent River|US|US-MD|Patuxent River Naval Air Station (Trapnell Field)|38.286|-76.412|4|medium|0
KNID||China Lake|US|US-CA|China Lake Naws (Armitage Field) Airport|35.685|-117.692|3|medium|0
KNIP|NIP|Jacksonville|US|US-FL|Jacksonville Naval Air Station (Towers Field)|30.236|-81.681|5|medium|0
KNJK|NJK|El Centro|US|US-CA|El Centro NAF Airport (Vraciu Field)|32.829|-115.672|7|medium|0
KNJM||Bogue|US|US-NC|Marine Corps Auxiliary Landing Field Bogue|34.690|-77.030|5|small|0
KNJW||Preston|US|US-MS|Joe Williams Naval Outlying Field|32.799|-88.834|5|small|0
KNKT||Cherry Point|US|US-NC|Cherry Point MCAS / Cunningham Field/|34.901|-76.881|5|medium|0
KNKX|NKX|San Diego|US|US-CA|Miramar Marine Corps Air Station - Mitscher Field|32.868|-117.143|5|medium|0
KNLC|NLC|Lemoore|US|US-CA|Lemoore Naval Air Station (Reeves Field) Airport|36.333|-119.952|4|medium|0
KNMM||Lauderdale|US|US-MS|Naval Air Station Meridian / McCain Field|32.553|-88.554|5|medium|0
KNOG||Orange Grove|US|US-TX|Orange Grove Naval Auxiliary Landing Field|27.901|-98.052|5|small|0
KNOW||Port Angeles|US|US-WA|Port Angeles Cgas Airport|48.141|-123.414|7|small|0
KNPA|NPA|Pensacola|US|US-FL|Naval Air Station Pensacola Forrest Sherman Field|30.353|-87.319|6|medium|0
KNQA|NQA|Millington|US|US-TN|Millington-Memphis Airport|35.357|-89.870|5|medium|0
KNQI|NQI|Kingsville|US|US-TX|Kingsville Naval Air Station|27.507|-97.810|5|medium|0
KNQX|NQX|Key West|US|US-FL|Naval Air Station Key West/Boca Chica Field|24.576|-81.689|7|medium|0
KNRB|NRB|Jacksonville|US|US-FL|Naval Station Mayport / Admiral David L McDonald Field|30.391|-81.425|5|medium|0
KNRN||Norton|US|US-KS|Norton Municipal Airport|39.850|-99.895|5|small|0
KNRS|NRS|Imperial Beach|US|US-CA|Naval Outlying Field Imperial Beach (Ream Field)|32.567|-117.117|6|small|0
KNSE|NSE|Milton|US|US-FL|Whiting Field Naval Air Station - North|30.724|-87.022|5|medium|0
KNSI||San Nicolas Island|US|US-CA|San Nicolas Island Nolf Airport|33.240|-119.458|3|small|0
KNTD|NTD|Point Mugu|US|US-CA|Point Mugu Naval Air Station (Naval Base Ventura Co)|34.120|-119.121|6|medium|0
KNTU|NTU|Virginia Beach|US|US-VA|Oceana Naval Air Station|36.821|-76.034|6|medium|0
KNUC||San Clemente Island|US|US-CA|San Clemente Island Naval Auxiliary Landing Field|33.023|-118.588|4|small|0
KNUI||St Inigoes|US|US-MD|Naval Outlying Landing Field Webster|38.144|-76.427|6|small|0
KNUQ|NUQ|Mountain View|US|US-CA|Moffett Federal Airfield|37.416|-122.049|6|medium|0
KNUW|NUW|Oak Harbor|US|US-WA|Whidbey Island Naval Air Station (Ault Field)|48.352|-122.656|4|medium|0
KNVD|NVD|Nevada|US|US-MO|Nevada Municipal Airport|37.852|-94.305|9|small|0
KNWL||Corpus Christi|US|US-TX|Waldron Field Naval Outlying Landing Field|27.635|-97.312|6|small|0
KNXP||Twentynine Palms|US|US-CA|Twentynine Palms Strategic Expeditionary Landing Field|34.296|-116.162|4|medium|0
KNY0||Johnstown|US|US-NY|Fulton County Airport|42.998|-74.330|5|small|0
KNYG|NYG|Quantico|US|US-VA|Quantico Marine Corps Airfield / Turner Field|38.502|-77.305|4|medium|0
KNYL|YUM|Yuma|US|US-AZ|Yuma International Airport / Marine Corps Air Station Yuma|32.651|-114.609|3|medium|1
KNZY|NZY|San Diego|US|US-CA|North Island Naval Air Station-Halsey Field|32.699|-117.215|7|medium|0
KO05||Chester|US|US-CA|Rogers Field|40.282|-121.241|4|small|0
KO26||Lone Pine|US|US-CA|Lone Pine/Death Valley Airport|36.588|-118.052|4|small|0
KO32||Reedley|US|US-CA|Reedley Municipal Airport|36.666|-119.450|6|small|0
KO54||Weaverville|US|US-CA|Lonnie Pool Field Weaverville Airport|40.746|-122.922|5|small|0
KO59||Cedarville|US|US-CA|Cedarville Airport|41.553|-120.166|9|small|0
KO86||Trinity Center|US|US-CA|Trinity Center Airport|40.983|-122.694|5|small|0
KOAJ|OAJ|Richlands|US|US-NC|Albert J Ellis Airport|34.829|-77.612|5|medium|1
KOAK|OAK|Oakland|US|US-CA|Oakland San Francisco Bay Airport|37.720|-122.221|5|large|1
KOAR|OAR|Marina|US|US-CA|Marina Municipal Airport|36.682|-121.762|6|small|0
KOBE|OBE|Okeechobee|US|US-FL|Okeechobee County Airport|27.263|-80.850|4|small|0
KOCF|OCF|Ocala|US|US-FL|Ocala International Airport - Jim Taylor Field|29.173|-82.224|4|small|0
KOCH|OCH|Nacogdoches|US|US-TX|A L Mangham Jr. Regional Airport|31.578|-94.710|4|small|0
KOCQ||Oconto|US|US-WI|J. Douglas Bake Memorial Airport|44.874|-87.912|5|small|0
KOCW|OCW|Washington|US|US-NC|Warren Field|35.570|-77.050|5|small|0
KODO|ODT|Odessa|US|US-TX|Odessa Schlemeyer Field|31.921|-102.387|6|small|0
KODX||Ord|US|US-NE|Evelyn Sharp Field|41.624|-98.952|4|small|0
KOEB||Coldwater|US|US-MI|Branch County Memorial Airport|41.933|-85.053|5|small|0
KOEL||Oakley|US|US-KS|Oakley Municipal Airport|39.110|-100.816|5|small|0
KOEO|OEO|Osceola|US|US-WI|L O Simenstad Municipal Airport|45.310|-92.692|5|small|0
KOFF|OFF|Omaha|US|US-NE|Offutt Air Force Base|41.119|-95.909|6|medium|0
KOFK|OFK|Norfolk|US|US-NE|Karl Stefan Memorial Airport|41.986|-97.435|3|medium|0
KOFP||Hanover|US|US-VA|Hanover County Municipal Airport|37.709|-77.437|5|small|0
KOGA|OGA|Ogallala|US|US-NE|Ogallala Municipal Airport Searle Field|41.119|-101.770|4|small|0
KOGB|OGB|Orangeburg|US|US-SC|Orangeburg Municipal Airport|33.457|-80.859|4|medium|0
KOGD|OGD|Ogden|US|US-UT|Ogden Hinckley Airport|41.196|-112.012|4|medium|1
KOGS|OGS|Ogdensburg|US|US-NY|Ogdensburg International Airport|44.682|-75.466|4|medium|1
KOIC|OIC|Norwich|US|US-NY|Lt Warren Eaton Airport|42.567|-75.524|4|small|0
KOIN||Oberlin|US|US-KS|Oberlin Municipal Airport|39.834|-100.539|5|small|0
KOJA||Weatherford|US|US-OK|Thomas P Stafford Airport|35.545|-98.669|6|small|0
KOJC|OJC|Olathe|US|US-KS|Johnson County Executive Airport|38.848|-94.738|7|small|0
KOKB|OCN|Oceanside|US|US-CA|Oceanside Municipal Airport|33.218|-117.352|3|medium|0
KOKC|OKC|Oklahoma City|US|US-OK|OKC Will Rogers World Airport|35.393|-97.598|1|large|1
KOKK|OKK|Kokomo|US|US-IN|Kokomo Municipal Airport|40.528|-86.059|4|small|0
KOKM|OKM|Okmulgee|US|US-OK|Okmulgee Regional Airport|35.668|-95.949|5|small|0
KOKV|WGO|Winchester|US|US-VA|Winchester Regional Airport|39.144|-78.144|5|small|0
KOKZ||Sandersville|US|US-GA|Kaolin Field|32.967|-82.838|5|small|0
KOLD|OLD|Old Town|US|US-ME|Dewitt Field - Old Town Municipal Airport|44.953|-68.674|9|small|0
KOLE|OLE|Olean|US|US-NY|Cattaraugus County-Olean Airport|42.241|-78.371|6|small|0
KOLF|OLF|Wolf Point|US|US-MT|L M Clayton Airport|48.095|-105.575|4|medium|1
KOLG||Solon Springs|US|US-WI|Solon Springs Municipal Airport|46.315|-91.816|5|small|0
KOLM|OLM|Olympia|US|US-WA|Olympia Regional Airport|46.969|-122.903|4|medium|1
KOLS|OLS|Nogales|US|US-AZ|Nogales International Airport|31.418|-110.848|4|medium|0
KOLU|OLU|Columbus|US|US-NE|Columbus Municipal Airport|41.448|-97.340|4|medium|0
KOLV|OLV|Olive Branch|US|US-MS|Olive Branch Airport|34.979|-89.787|6|small|0
KOLY|OLY|Olney-Noble|US|US-IL|Olney Noble Airport|38.722|-88.176|5|small|0
KOLZ||Oelwein|US|US-IA|Oelwein Municipal Airport|42.681|-91.974|5|small|0
KOMA|OMA|Omaha|US|US-NE|Eppley Airfield|41.303|-95.894|2|large|1
KOMH||Orange|US|US-VA|Orange County Airport|38.247|-78.046|5|small|0
KOMK|OMK|Omak|US|US-WA|Omak Airport|48.464|-119.518|3|small|0
KOMN||Ormond Beach|US|US-FL|Ormond Beach Municipal Airport|29.301|-81.114|6|small|0
KONA|ONA|Winona|US|US-MN|Winona Municipal Airport Max Conrad Field|44.077|-91.708|5|small|0
KONL|ONL|O'Neill|US|US-NE|O'Neill Municipal Airport–John L Baker Field|42.469|-98.687|4|small|0
KONM|ONM|Socorro|US|US-NM|Socorro Municipal Airport|34.022|-106.903|4|small|0
KONO|ONO|Ontario|US|US-OR|Ontario Municipal Airport|44.020|-117.013|4|medium|0
KONP|ONP|Newport|US|US-OR|Newport Municipal Airport|44.580|-124.058|3|medium|0
KONT|ONT|Ontario|US|US-CA|Ontario International Airport|34.056|-117.601|4|large|1
KONX||Maple|US|US-NC|Currituck County Regional Airport|36.399|-76.016|5|small|0
KONZ||Detroit/Grosse Ile|US|US-MI|Grosse Ile Municipal Airport|42.099|-83.161|6|small|0
KOOA|OOA|Cedar|US|US-IA|Oskaloosa Municipal Airport|41.226|-92.494|6|small|0
KOPF|OPF|Miami|US|US-FL|Miami-Opa Locka Executive Airport|25.907|-80.278|6|medium|1
KOPL|OPL|Opelousas|US|US-LA|St Landry Parish Ahart Field|30.558|-92.099|4|small|0
KOPN||Thomaston|US|US-GA|Thomaston Upson County Airport|32.955|-84.263|4|small|0
KOQN||West Chester|US|US-PA|Brandywine Regional Airport|39.990|-75.582|6|small|0
KOQU|NCO|North Kingstown|US|US-RI|Quonset State Airport|41.597|-71.412|6|medium|0
KORB||Orr|US|US-MN|Orr Regional Airport|48.016|-92.856|5|small|0
KORD|ORD|Chicago|US|US-IL|Chicago O'Hare International Airport|41.979|-87.905|0|large|1
KORE||Orange|US|US-MA|Orange Municipal Airport|42.570|-72.289|5|small|0
KORF|ORF|Norfolk|US|US-VA|Norfolk International Airport|36.895|-76.201|3|large|1
KORG||Orange|US|US-TX|Orange County Airport|30.069|-93.801|5|small|0
KORH|ORH|Worcester|US|US-MA|Worcester Regional Airport|42.267|-71.876|4|medium|1
KORK||North Little Rock|US|US-AR|North Little Rock Municipal Airport|34.833|-92.254|7|small|0
KORL|ORL|Orlando|US|US-FL|Orlando Executive Airport|28.546|-81.333|5|medium|0
KORS|ESD|Eastsound|US|US-WA|Orcas Island Airport|48.708|-122.910|5|medium|1
KOSA|MPS|Mount Pleasant|US|US-TX|Mount Pleasant Regional Airport|33.096|-94.962|4|small|0
KOSC|OSC|Oscoda|US|US-MI|Oscoda Wurtsmith Airport|44.452|-83.394|4|small|0
KOSH|OSH|Oshkosh|US|US-WI|Wittman Regional Airport|43.984|-88.557|4|medium|0
KOSU|OSU|Columbus|US|US-OH|The Ohio State University Airport - Don Scott Field|40.080|-83.073|6|medium|0
KOTG|OTG|Worthington|US|US-MN|Worthington Municipal Airport|43.655|-95.577|4|small|0
KOTH|OTH|North Bend|US|US-OR|Southwest Oregon Regional Airport|43.417|-124.246|3|medium|1
KOTM|OTM|Ottumwa|US|US-IA|Ottumwa Regional Airport|41.106|-92.450|3|medium|0
KOUN|OUN|Norman|US|US-OK|University of Oklahoma Westheimer Airport|35.246|-97.472|6|small|0
KOVE|OVE|Oroville|US|US-CA|Oroville Municipal Airport|39.488|-121.622|3|small|0
KOVL||Olivia|US|US-MN|Olivia Regional Airport|44.779|-95.033|5|small|0
KOVS||Boscobel|US|US-WI|Boscobel Airport|43.160|-90.675|5|small|0
KOWA|OWA|Owatonna|US|US-MN|Owatonna Degner Regional Airport|44.123|-93.261|5|small|0
KOWB|OWB|Owensboro|US|US-KY|Owensboro Daviess County Airport|37.740|-87.167|4|medium|1
KOWD|OWD|Norwood|US|US-MA|Norwood Memorial Airport|42.190|-71.173|5|medium|0
KOWI||Ottawa|US|US-KS|Ottawa Municipal Airport|38.539|-95.253|5|small|0
KOWP||Sand Springs|US|US-OK|William R. Pogue Municipal Airport|36.175|-96.152|6|small|0
KOWX||Ottawa|US|US-OH|Putnam County Airport|41.036|-83.982|6|small|0
KOXB|OCE|Ocean City|US|US-MD|Ocean City Municipal Airport|38.310|-75.124|4|medium|1
KOXC|OXC|Oxford|US|US-CT|Waterbury Oxford Airport|41.479|-73.135|6|small|0
KOXD|OXD|Oxford|US|US-OH|Miami University Airport|39.502|-84.784|6|small|0
KOXI||Knox|US|US-IN|Starke County Airport|41.330|-86.662|5|small|0
KOXR|OXR|Oxnard|US|US-CA|Oxnard Airport|34.201|-119.207|6|medium|0
KOXV||Knoxville|US|US-IA|Knoxville Municipal Airport|41.299|-93.114|5|small|0
KOYM|STQ|St Marys|US|US-PA|St Marys Municipal Airport|41.412|-78.503|5|small|0
KOZA|OZA|Ozona|US|US-TX|Ozona Municipal Airport|30.735|-101.203|4|small|0
KOZR|OZR|Fort Rucker/Ozark|US|US-AL|Cairns AAF (Fort Rucker) Air Field|31.276|-85.713|6|medium|0
KOZS||Camdenton|US|US-MO|Camdenton Memorial Airport|37.974|-92.691|6|small|0
KOZW||Howell|US|US-MI|Livingston County Spencer J. Hardy Airport|42.629|-83.982|5|small|0
KP08||Coolidge|US|US-AZ|Coolidge Municipal Airport|32.936|-111.427|5|small|0
KP33|CWX|Willcox|US|US-AZ|Cochise County Airport|32.245|-109.895|4|small|0
KP52|CTW|Cottonwood|US|US-AZ|Cottonwood Airport|34.730|-112.035|5|small|0
KPAE|PAE|Everett|US|US-WA|Seattle Paine Field International Airport|47.906|-122.282|4|medium|1
KPAH|PAH|Paducah|US|US-KY|Barkley Regional Airport|37.061|-88.774|3|medium|1
KPAM|PAM|Panama City|US|US-FL|Tyndall Air Force Base|30.070|-85.575|5|medium|0
KPAN|PJB|Payson|US|US-AZ|Payson Airport|34.257|-111.339|4|small|0
KPAO|PAO|Palo Alto|US|US-CA|Palo Alto Airport|37.461|-122.115|5|medium|0
KPBF|PBF|Pine Bluff|US|US-AR|Pine Bluff Regional Airport, Grider Field|34.174|-91.936|4|medium|0
KPBG|PBG|Plattsburgh|US|US-NY|Plattsburgh International Airport|44.651|-73.468|5|medium|1
KPBH||Phillips|US|US-WI|Price County Airport|45.709|-90.402|3|small|0
KPBX|PVL|Pikeville|US|US-KY|Pike County Airport Hatcher Field|37.561|-82.570|5|small|0
KPCD||Perryville|US|US-MO|Perryville Regional Airport|37.869|-89.862|5|small|0
KPCM||Plant City|US|US-FL|Plant City Municipal Airport|28.000|-82.164|5|small|0
KPCW||Port Clinton|US|US-OH|Erie-Ottawa International Airport|41.516|-82.868|4|medium|1
KPCZ||Waupaca|US|US-WI|Waupaca Municipal Airport|44.333|-89.020|5|small|0
KPDC|PCD|Prairie Du Chien|US|US-WI|Prairie Du Chien Municipal Airport|43.019|-91.124|4|small|0
KPDK|PDK|Atlanta|US|US-GA|DeKalb Peachtree Airport|33.876|-84.302|6|medium|1
KPDT|PDT|Pendleton|US|US-OR|Eastern Oregon Regional Airport at Pendleton|45.695|-118.841|3|medium|1
KPDX|PDX|Portland|US|US-OR|Portland International Airport|45.589|-122.598|2|large|1
KPEA||Pella|US|US-IA|Pella Municipal Airport|41.400|-92.946|6|small|0
KPEO||Penn Yan|US|US-NY|Penn Yan Airport|42.637|-77.053|4|small|0
KPEQ|PEQ|Pecos|US|US-TX|Pecos Municipal Airport|31.382|-103.511|5|small|0
KPEX||Paynesville|US|US-MN|Paynesville Municipal Airport|45.372|-94.745|5|small|0
KPEZ||Pleasanton|US|US-TX|Pleasanton Municipal Airport|28.954|-98.520|4|small|0
KPGA|PGA|Page|US|US-AZ|Page Municipal Airport|36.924|-111.448|3|medium|1
KPGD|PGD|Punta Gorda|US|US-FL|Punta Gorda Airport|26.920|-81.991|5|medium|1
KPGV|PGV|Greenville|US|US-NC|Pitt-Greenville Airport|35.636|-77.384|4|medium|1
KPHD|PHD|New Philadelphia|US|US-OH|Harry Clever Field|40.471|-81.420|4|small|0
KPHF|PHF|Newport News|US|US-VA|Newport News Williamsburg International Airport|37.132|-76.493|5|medium|1
KPHG||Phillipsburg|US|US-KS|Phillipsburg Municipal Airport|39.736|-99.317|9|small|0
KPHL|PHL|Philadelphia|US|US-PA|Philadelphia International Airport|39.872|-75.241|2|large|1
KPHN|PHN|Port Huron|US|US-MI|St Clair County International Airport|42.911|-82.529|3|small|0
KPHP|PHP|Philip|US|US-SD|Philip Airport|44.049|-101.601|4|small|0
KPHT|PHT|Paris|US|US-TN|Henry County Airport|36.338|-88.383|4|small|0
KPHX|PHX|Phoenix|US|US-AZ|Phoenix Sky Harbor International Airport|33.435|-112.006|1|large|1
KPIA|PIA|Peoria|US|US-IL|General Wayne A. Downing Peoria International Airport|40.664|-89.693|2|medium|1
KPIB|PIB|Moselle|US|US-MS|Hattiesburg Laurel Regional Airport|31.467|-89.337|4|medium|1
KPIE|PIE|Pinellas Park|US|US-FL|St. Petersburg Clearwater International Airport|27.910|-82.687|6|large|1
KPIH|PIH|Pocatello|US|US-ID|Pocatello Regional Airport|42.910|-112.596|2|medium|1
KPIL||Port Isabel|US|US-TX|Port Isabel Cameron County Airport|26.166|-97.346|5|small|0
KPIM|PIM|Pine Mountain|US|US-GA|Harris County Airport|32.841|-84.882|6|small|0
KPIR|PIR|Pierre|US|US-SD|Pierre Regional Airport|44.383|-100.286|2|medium|1
KPIT|PIT|Pittsburgh|US|US-PA|Pittsburgh International Airport|40.492|-80.233|2|large|1
KPJC||Zelienople|US|US-PA|Zelienople Municipal Airport|40.802|-80.161|6|small|0
KPKB|PKB|Parkersburg (Williamstown)|US|US-WV|Mid Ohio Valley Regional Airport|39.345|-81.439|4|medium|1
KPKD|PKD|Park Rapids|US|US-MN|Park Rapids Municipal Airport Konshok Field|46.901|-95.073|4|small|0
KPKV||Port Lavaca|US|US-TX|Calhoun County Airport|28.654|-96.681|5|small|0
KPLD||Portland|US|US-IN|Portland Municipal Airport|40.451|-84.990|5|small|0
KPLN|PLN|Pellston|US|US-MI|Pellston Regional Airport of Emmet County Airport|45.571|-84.797|4|medium|1
KPLR|PLR|Pell City|US|US-AL|St Clair County Airport|33.559|-86.249|5|small|0
KPLU||Puyallup|US|US-WA|Pierce County-Thun Field|47.104|-122.287|6|small|0
KPMD|PMD|Palmdale|US|US-CA|Palmdale Regional Airport / USAF Plant 42 Airport|34.629|-118.085|6|medium|0
KPMH|PMH|Portsmouth|US|US-OH|Greater Portsmouth Regional Airport|38.840|-82.847|4|small|0
KPMP|PPM|Pompano Beach|US|US-FL|Pompano Beach Airpark|26.247|-80.111|7|small|0
KPMU||Batesville|US|US-MS|Panola County Airport|34.363|-89.893|5|small|0
KPMV||Plattsmouth|US|US-NE|Plattsmouth Municipal Airport|40.948|-95.917|5|small|0
KPNA|PWY|Pinedale|US|US-WY|Ralph Wenz Field|42.796|-109.807|5|medium|0
KPNC|PNC|Ponca City|US|US-OK|Ponca City Regional Airport|36.732|-97.100|3|medium|0
KPNE|PNE|Philadelphia|US|US-PA|Northeast Philadelphia Airport|40.082|-75.011|6|medium|0
KPNM||Princeton|US|US-MN|Princeton Municipal Airport|45.560|-93.608|5|small|0
KPNS|PNS|Pensacola|US|US-FL|Pensacola International Airport|30.473|-87.187|4|large|1
KPNT||Pontiac|US|US-IL|Pontiac Municipal Airport|40.924|-88.624|5|small|0
KPOB|POB|Fort Bragg|US|US-NC|Pope Field|35.171|-79.015|5|medium|0
KPOC|POC|La Verne|US|US-CA|Brackett Field|34.092|-117.782|6|small|0
KPOE|POE|Fort Polk|US|US-LA|Polk Army Air Field|31.045|-93.192|3|medium|0
KPOF|POF|Poplar Bluff|US|US-MO|Poplar Bluff Municipal Airport|36.774|-90.325|4|small|0
KPOU|POU|Poughkeepsie|US|US-NY|Dutchess County Airport|41.627|-73.884|3|medium|0
KPOV||Ravenna|US|US-OH|Portage County Regional Airport|41.210|-81.252|5|small|0
KPOY|POY|Powell|US|US-WY|Powell Municipal Airport|44.867|-108.793|5|small|0
KPPA|PPA|Pampa|US|US-TX|Perry Lefors Field|35.613|-100.996|5|small|0
KPPF|PPF|Parsons|US|US-KS|Tri-City Airport|37.330|-95.506|5|small|0
KPPO|LPO|La Porte|US|US-IN|La Porte Municipal Airport|41.572|-86.734|6|small|0
KPPQ||Pittsfield|US|US-IL|Pittsfield Penstone Municipal Airport|39.639|-90.778|4|small|0
KPQI|PQI|Presque Isle|US|US-ME|Presque Isle International Airport|46.689|-68.045|5|medium|1
KPQL|PGL|Pascagoula|US|US-MS|Trent Lott International Airport|30.463|-88.529|5|small|0
KPQN||Pipestone|US|US-MN|Pipestone Municipal Airport|43.983|-96.300|5|small|0
KPRB|PRB|Paso Robles|US|US-CA|Paso Robles Municipal Airport|35.673|-120.627|3|medium|0
KPRC|PRC|Prescott|US|US-AZ|Prescott Regional Airport - Ernest A. Love Field|34.654|-112.420|3|medium|1
KPRG||Paris|US|US-IL|Edgar County Airport|39.700|-87.670|5|small|0
KPRN||Greenville|US|US-AL|Mac Crenshaw Memorial Airport|31.846|-86.611|5|small|0
KPRO|PRO|Perry|US|US-IA|Perry Municipal Airport|41.828|-94.160|5|small|0
KPRS||Presidio|US|US-TX|Presidio Lely International Airport|29.634|-104.361|4|small|0
KPRX|PRX|Paris|US|US-TX|Cox Field|33.637|-95.451|4|medium|0
KPSB|PSB|Philipsburg|US|US-PA|Mid-State Regional Airport|40.884|-78.087|9|small|0
KPSC|PSC|Pasco|US|US-WA|Tri Cities Airport|46.265|-119.119|5|medium|1
KPSF|PSF|Pittsfield|US|US-MA|Pittsfield Municipal Airport|42.427|-73.293|4|small|0
KPSK|PSK|Dublin|US|US-VA|New River Valley Airport|37.137|-80.678|4|small|0
KPSM|PSM|Portsmouth|US|US-NH|Portsmouth International Airport at Pease|43.078|-70.823|4|medium|1
KPSN|PSN|Palestine|US|US-TX|Palestine Municipal Airport|31.780|-95.706|4|small|0
KPSO|PGO|Pagosa Springs|US|US-CO|Stevens Field|37.286|-107.056|4|small|0
KPSP|PSP|Palm Springs|US|US-CA|Palm Springs International Airport|33.830|-116.507|5|large|1
KPSX|PSX|Palacios|US|US-TX|Palacios Municipal Airport|28.728|-96.251|4|small|0
KPTB|PTB|Petersburg|US|US-VA|Dinwiddie County Airport|37.184|-77.507|4|small|0
KPTD||Potsdam|US|US-NY|Potsdam Municipal Airport Damon Field|44.677|-74.949|5|small|0
KPTK|PTK|Pontiac|US|US-MI|Oakland County International Airport|42.666|-83.420|5|medium|0
KPTN|PTN|Patterson|US|US-LA|Harry P Williams Memorial Airport|29.709|-91.339|4|small|0
KPTS|PTS|Pittsburg|US|US-KS|Atkinson Municipal Airport|37.450|-94.731|5|small|0
KPTT|PTT|Pratt|US|US-KS|Pratt Regional Airport|37.702|-98.747|4|small|0
KPTV|PTV|Porterville|US|US-CA|Porterville Municipal Airport|36.030|-119.063|4|small|0
KPTW|PTW|Pottstown|US|US-PA|Heritage Field|40.240|-75.557|5|small|0
KPUB|PUB|Pueblo|US|US-CO|Pueblo Memorial Airport|38.289|-104.497|2|medium|1
KPUC|PUC|Price|US|US-UT|Carbon County Regional Airport / Buck Davis Field|39.614|-110.751|3|small|0
KPUJ||Dallas|US|US-GA|Silver Comet Field at Paulding Northwest Atlanta Airport|33.912|-84.941|6|small|0
KPUW|PUW|Pullman|US|US-WA|Pullman-Moscow Regional Airport|46.742|-117.112|5|medium|1
KPVB||Platteville|US|US-WI|Platteville Municipal Airport|42.689|-90.444|5|small|0
KPVC|PVC|Provincetown|US|US-MA|Provincetown Municipal Airport|42.072|-70.221|3|small|0
KPVD|PVD|Providence/Warwick|US|US-RI|Rhode Island T. F. Green International Airport|41.725|-71.426|3|large|1
KPVE||Darden|US|US-TN|Beech River Regional Airport|35.656|-88.195|3|small|0
KPVF|PVF|Placerville|US|US-CA|Placerville Airport|38.724|-120.753|4|small|0
KPVG||Chesapeake|US|US-VA|Hampton Roads Executive Airport|36.780|-76.449|6|small|0
KPVJ||Pauls Valley|US|US-OK|Pauls Valley Municipal Airport|34.711|-97.223|5|small|0
KPVU|PVU|Provo|US|US-UT|Provo Municipal Airport|40.219|-111.722|4|medium|1
KPVW|PVW|Plainview|US|US-TX|Hale County Airport|34.168|-101.717|4|small|0
KPWA|PWA|Oklahoma City|US|US-OK|Wiley Post Airport|35.534|-97.647|6|small|0
KPWC||Pine River|US|US-MN|Pine River Regional Airport|46.725|-94.382|4|small|0
KPWD|PWD|Plentywood|US|US-MT|Sher-Wood Airport|48.790|-104.534|4|small|0
KPWG||Waco|US|US-TX|McGregor Executive Airport|31.485|-97.316|6|small|0
KPWK|PWK|Chicago/Prospect Heights/Wheeling|US|US-IL|Chicago Executive Airport|42.114|-87.901|6|medium|0
KPWM|PWM|Portland|US|US-ME|Portland International Jetport|43.646|-70.309|1|large|1
KPWT|PWT|Bremerton|US|US-WA|Bremerton National Airport|47.490|-122.765|5|medium|0
KPXE||Perry|US|US-GA|Perry Houston County Airport|32.511|-83.767|6|small|0
KPYM|PYM|Plymouth|US|US-MA|Plymouth Municipal Airport|41.909|-70.729|5|small|0
KPYX||Perryton|US|US-TX|Perryton Ochiltree County Airport|36.413|-100.752|4|small|0
KPZQ||Rogers City|US|US-MI|Presque Isle County Airport|45.407|-83.813|4|small|0
KRAC|RAC|Racine|US|US-WI|John H Batten Airport|42.761|-87.815|5|small|0
KRAL|RAL|Riverside|US|US-CA|Riverside Municipal Airport|33.952|-117.445|6|medium|0
KRAP|RAP|Rapid City|US|US-SD|Rapid City Regional Airport|44.045|-103.057|2|medium|1
KRAS||Port Aransas|US|US-TX|Mustang Beach Airport|27.812|-97.089|7|small|0
KRAW||Warsaw|US|US-MO|Warsaw Municipal Airport|38.347|-93.345|6|small|0
KRBD|RBD|Dallas|US|US-TX|Dallas Executive Airport|32.681|-96.868|5|small|0
KRBG|RBG|Roseburg|US|US-OR|Roseburg Regional Airport|43.239|-123.356|4|small|0
KRBL|RBL|Red Bluff|US|US-CA|Red Bluff Municipal Airport|40.151|-122.252|5|medium|0
KRBO||Robstown|US|US-TX|Nueces County Airport|27.778|-97.690|6|small|0
KRBW|RBW|Walterboro|US|US-SC|Lowcountry Regional Airport|32.921|-80.641|5|small|0
KRCA|RCA|Rapid City|US|US-SD|Ellsworth Air Force Base|44.145|-103.104|6|medium|0
KRCE||Oklahoma City|US|US-OK|Clarence E Page Municipal Airport|35.488|-97.824|6|small|0
KRCM||Warrensburg|US|US-MO|Skyhaven Airport|38.784|-93.803|6|small|0
KRCR|RCR|Rochester|US|US-IN|Fulton County Airport|41.066|-86.182|5|small|0
KRCV||Del Norte|US|US-CO|Astronaut Kent Rominger Airport|37.714|-106.354|4|small|0
KRCX||Ladysmith|US|US-WI|Rusk County Airport|45.497|-91.001|5|small|0
KRCZ||Rockingham|US|US-NC|Richmond County Airport|34.891|-79.760|5|small|0
KRDD|RDD|Redding|US|US-CA|Redding Municipal Airport|40.509|-122.293|4|medium|1
KRDG|RDG|Reading|US|US-PA|Reading Regional Airport (Carl A Spaatz Field)|40.379|-75.965|4|medium|0
KRDK||Red Oak|US|US-IA|Red Oak Municipal Airport|41.011|-95.260|5|small|0
KRDM|RDM|Redmond|US|US-OR|Roberts Field|44.254|-121.150|3|medium|1
KRDR|RDR|Grand Forks|US|US-ND|Grand Forks Air Force Base|47.961|-97.401|6|medium|0
KRDU|RDU|Raleigh/Durham|US|US-NC|Raleigh-Durham International Airport|35.879|-78.787|3|large|1
KREG||Gonzales|US|US-LA|Louisiana Regional Airport|30.173|-90.941|4|small|0
KREO|REO|Rome|US|US-OR|Rome State Airport|42.578|-117.885|3|small|0
KRFD|RFD|Chicago/Rockford|US|US-IL|Chicago Rockford International Airport|42.195|-89.097|3|medium|1
KRFI||Henderson|US|US-TX|Rusk County Airport|32.142|-94.852|5|small|0
KRGA||Richmond|US|US-KY|Central Kentucky Regional Airport|37.631|-84.332|5|medium|0
KRGK||Red Wing|US|US-MN|Red Wing Regional Airport|44.589|-92.485|4|small|0
KRHI|RHI|Rhinelander|US|US-WI|Rhinelander Oneida County Airport|45.631|-89.467|4|medium|1
KRHP||Andrews|US|US-NC|Western Carolina Regional Airport|35.195|-83.863|4|medium|0
KRHV|RHV|San Jose|US|US-CA|Reid-Hillview Airport of Santa Clara County|37.333|-121.819|5|small|0
KRIC|RIC|Richmond|US|US-VA|Richmond International Airport|37.505|-77.320|2|large|1
KRID|RID|Richmond|US|US-IN|Richmond Municipal Airport|39.757|-84.843|5|small|0
KRIL|RIL|Rifle|US|US-CO|Garfield County Regional Airport|39.526|-107.727|4|medium|0
KRIV|RIV|Riverside|US|US-CA|March Air Reserve Base|33.881|-117.259|5|medium|0
KRIW|RIW|Riverton|US|US-WY|Central Wyoming Regional Airport|43.064|-108.460|5|medium|1
KRKD|RKD|Rockland|US|US-ME|Knox County Regional Airport|44.060|-69.099|4|medium|1
KRKP|RKP|Rockport|US|US-TX|Aransas County Airport|28.087|-97.045|4|small|0
KRKR|RKR|Poteau|US|US-OK|Robert S Kerr Airport|35.022|-94.621|5|small|0
KRKS|RKS|Rock Springs|US|US-WY|Southwest Wyoming Regional Airport|41.594|-109.065|3|medium|1
KRKW|RKW|Rockwood|US|US-TN|Rockwood Municipal Airport|35.922|-84.690|5|small|0
KRLD|RLD|Richland|US|US-WA|Richland Airport|46.306|-119.304|6|small|0
KRME|RME|Rome|US|US-NY|Griffiss International Airport|43.234|-75.407|3|medium|0
KRMG|RMG|Rome|US|US-GA|Richard B Russell Airport|34.351|-85.158|4|medium|0
KRMN||Fredericksburg|US|US-VA|Stafford Regional Airport|38.398|-77.455|6|small|0
KRMY||Marshall|US|US-MI|Brooks Field|42.251|-84.955|5|small|0
KRNC|RNC|Mc Minnville|US|US-TN|Warren County Memorial Airport|35.699|-85.844|5|small|0
KRND|RND|Universal City|US|US-TX|Randolph Air Force Base|29.530|-98.279|6|medium|0
KRNH|RNH|New Richmond|US|US-WI|New Richmond Regional Airport|45.148|-92.538|4|medium|0
KRNM||Ramona|US|US-CA|Ramona Airport|33.039|-116.915|5|small|0
KRNO|RNO|Reno|US|US-NV|Reno Tahoe International Airport|39.499|-119.768|2|large|1
KRNP||Owosso|US|US-MI|Owosso Community Airport|42.993|-84.139|5|small|0
KRNT|RNT|Renton|US|US-WA|Renton Municipal Airport|47.493|-122.216|7|small|0
KRNV||Cleveland|US|US-MS|Cleveland Municipal Airport|33.761|-90.758|5|small|0
KROA|ROA|Roanoke|US|US-VA|Roanoke–Blacksburg Regional Airport|37.325|-79.975|3|medium|1
KROC|ROC|Rochester|US|US-NY|Frederick Douglass Greater Rochester International Airport|43.119|-77.672|3|large|1
KROG|ROG|Rogers|US|US-AR|Rogers Municipal Airport-Carter Field|36.372|-94.107|6|small|0
KROS||Rush City|US|US-MN|Rush City Regional Airport|45.698|-92.953|5|small|0
KROW|ROW|Roswell|US|US-NM|Roswell Air Center Airport|33.302|-104.531|3|medium|1
KROX|ROX|Roseau|US|US-MN|Roseau Municipal Rudy Billberg Field|48.856|-95.697|3|small|0
KRPD|RIE|Rice Lake|US|US-WI|Rice Lake Regional Airport - Carl's Field|45.423|-91.773|4|small|0
KRPH||Graham|US|US-TX|Graham Municipal Airport|33.110|-98.555|5|small|0
KRPJ||Rochelle|US|US-IL|Rochelle Municipal Airport - Koritz Field|41.893|-89.078|6|small|0
KRPX|RPX|Roundup|US|US-MT|Roundup Airport|46.475|-108.541|4|small|0
KRQB|WBR|Big Rapids|US|US-MI|Roben Hood Airport|43.723|-85.504|4|small|0
KRQE||Window Rock|US|US-AZ|Window Rock Airport|35.652|-109.067|6|small|0
KRQO|RQO|El Reno|US|US-OK|El Reno Regional Airport|35.473|-98.006|5|small|0
KRRL|RRL|Merrill|US|US-WI|Merrill Municipal Airport|45.199|-89.713|5|small|0
KRRT|RRT|Warroad|US|US-MN|Warroad International Memorial Airport|48.941|-95.348|6|small|0
KRSL|RSL|Russell|US|US-KS|Russell Municipal Airport|38.872|-98.812|3|medium|0
KRSN|RSN|Ruston|US|US-LA|Ruston Regional Airport|32.514|-92.589|4|small|0
KRST|RST|Rochester|US|US-MN|Rochester International Airport|43.908|-92.500|3|medium|1
KRSV||Robinson|US|US-IL|Robinson Municipal Airport|39.016|-87.650|5|small|0
KRSW|RSW|Fort Myers|US|US-FL|Southwest Florida International Airport|26.535|-81.753|6|large|1
KRTN|RTN|Raton|US|US-NM|Raton Municipal Airport / Crews Field|36.742|-104.502|4|small|0
KRTS||Reno|US|US-NV|Reno-Stead Airport|39.667|-119.876|5|small|0
KRUE||Russellville|US|US-AR|Russellville Regional Airport|35.259|-93.093|4|small|0
KRUG||Rugby|US|US-ND|Rugby Municipal Airport|48.390|-100.024|5|small|0
KRUQ|SRW|Salisbury|US|US-NC|Mid-Carolina Regional Airport|35.646|-80.520|4|small|0
KRUT|RUT|Rutland|US|US-VT|Rutland - Southern Vermont Regional Airport|43.529|-72.950|4|medium|1
KRVF||Twin Bridges|US|US-MT|Ruby Valley Field|45.534|-112.300|5|small|0
KRVJ||Reidsville|US|US-GA|Swinton Smith Field at Reidsville Municipal Airport|32.059|-82.154|5|small|0
KRVL|RED|Reedsville|US|US-PA|Mifflin County Airport|40.677|-77.627|5|small|0
KRVS|RVS|Tulsa|US|US-OK|Tulsa Riverside Airport|36.040|-95.985|5|medium|0
KRWF|RWF|Redwood Falls|US|US-MN|Redwood Falls Municipal Airport|44.547|-95.082|3|medium|0
KRWI|RWI|Rocky Mount|US|US-NC|Rocky Mount Wilson Regional Airport|35.856|-77.892|3|medium|0
KRWL|RWL|Rawlins|US|US-WY|Rawlins Municipal Airport/Harvey Field|41.806|-107.200|3|medium|0
KRWV||Caldwell|US|US-TX|Caldwell Municipal Airport|30.515|-96.704|5|small|0
KRXE|RXE|Rexburg|US|US-ID|Rexburg Madison County Airport|43.834|-111.805|5|small|0
KRYM||Fort Ripley|US|US-MN|Ray S Miller Army Air Field|46.091|-94.360|5|small|0
KRYN||Tucson|US|US-AZ|Ryan Field|32.142|-111.175|6|small|0
KRYV||Watertown|US|US-WI|Watertown Municipal Airport|43.170|-88.723|5|small|0
KRYW||Lago Vista|US|US-TX|Lago Vista Texas Rusty Allen Airport|30.499|-97.969|5|small|0
KRYY||Atlanta|US|US-GA|Cobb County International Airport-McCollum Field|34.013|-84.597|6|medium|0
KRZL|RNZ|Rensselaer|US|US-IN|Jasper County Airport|40.948|-87.183|5|small|0
KRZN||Siren|US|US-WI|Burnett County Airport|45.823|-92.372|4|small|0
KRZR||Cleveland|US|US-TN|Cleveland Regional Jetport|35.211|-84.800|5|small|0
KRZT||Chillicothe|US|US-OH|Ross County Airport|39.440|-83.023|4|small|0
KS21|SUO|Sunriver|US|US-OR|Sunriver Airport|43.876|-121.453|5|small|0
KS25||Watford City|US|US-ND|Watford City Municipal Airport|47.796|-103.254|5|small|0
KS32||Cooperstown|US|US-ND|Cooperstown Municipal Airport|47.423|-98.106|5|small|0
KS33|MDJ|Madras|US|US-OR|Madras Municipal Airport|44.670|-121.155|5|small|0
KS34||Plains|US|US-MT|Plains Airport|47.473|-114.907|4|small|0
KS52||Winthrop|US|US-WA|Methow Valley State Airport|48.425|-120.146|4|small|0
KS59||Libby|US|US-MT|Libby Airport|48.284|-115.490|4|small|0
KS71||Chinook|US|US-MT|Edgar G Obie Airport|48.592|-109.251|5|small|0
KS85||Culbertson|US|US-MT|Big Sky Field|48.153|-104.504|5|small|0
KSAA|SAA|Saratoga|US|US-WY|Shively Field|41.445|-106.824|4|small|0
KSAC|SAC|Sacramento|US|US-CA|Sacramento Executive Airport|38.513|-121.493|6|medium|0
KSAD|SAD|Safford|US|US-AZ|Safford Regional Airport|32.855|-109.635|3|small|0
KSAF|SAF|Santa Fe|US|US-NM|Santa Fe Municipal Airport|35.617|-106.089|4|medium|1
KSAN|SAN|San Diego|US|US-CA|San Diego International Airport|32.734|-117.190|2|large|1
KSAR|SAR|Sparta|US|US-IL|Sparta Community Airport - Hunter Field|38.149|-89.699|5|small|0
KSAT|SAT|San Antonio|US|US-TX|San Antonio International Airport|29.534|-98.470|1|large|1
KSAV|SAV|Savannah|US|US-GA|Savannah Hilton Head International Airport|32.127|-81.200|3|large|1
KSAW|MQT|Gwinn|US|US-MI|Marquette Sawyer Regional Airport|46.351|-87.396|2|medium|1
KSAZ||Staples|US|US-MN|Staples Municipal Airport|46.381|-94.807|5|small|0
KSBA|SBA|Santa Barbara|US|US-CA|Santa Barbara Municipal Airport|34.426|-119.840|3|medium|1
KSBD|SBD|San Bernardino|US|US-CA|San Bernardino International Airport|34.097|-117.237|5|large|1
KSBM|SBM|Sheboygan|US|US-WI|Sheboygan County Memorial Airport|43.770|-87.851|4|small|0
KSBN|SBN|South Bend|US|US-IN|South Bend International Airport|41.708|-86.317|3|medium|1
KSBO||Swainsboro|US|US-GA|Emanuel County Airport|32.609|-82.370|5|small|0
KSBP|SBP|San Luis Obispo|US|US-CA|San Luis County Regional Airport|35.237|-120.642|5|medium|1
KSBS|SBS|Steamboat Springs|US|US-CO|Steamboat Springs Bob Adams Field|40.516|-106.866|5|small|0
KSBX|SBX|Shelby|US|US-MT|Shelby Airport|48.541|-111.871|5|small|0
KSBY|SBY|Salisbury|US|US-MD|Salisbury Ocean City Wicomico Regional Airport|38.340|-75.510|3|medium|1
KSCD||Sylacauga|US|US-AL|Merkel Field Sylacauga Municipal Airport|33.172|-86.305|5|small|0
KSCH|SCH|Schenectady|US|US-NY|Schenectady County Airport|42.853|-73.929|6|medium|0
KSCK|SCK|Stockton|US|US-CA|Stockton Metropolitan Airport|37.893|-121.238|4|medium|1
KSCR||Siler City|US|US-NC|Siler City Municipal Airport|35.704|-79.504|5|small|0
KSCX||Oneida|US|US-TN|Scott Municipal Airport|36.456|-84.586|5|small|0
KSDA||Shenandoah|US|US-IA|Shenandoah Municipal Airport|40.752|-95.414|5|small|0
KSDC||Williamson/Sodus|US|US-NY|Williamson Sodus Airport|43.235|-77.119|4|small|0
KSDF|SDF|Louisville|US|US-KY|Louisville Muhammad Ali International Airport|38.171|-85.735|3|large|1
KSDL|SCF|Scottsdale|US|US-AZ|Scottsdale Airport|33.623|-111.911|5|small|0
KSDM|SDM|San Diego|US|US-CA|Brown Field Municipal Airport|32.573|-116.980|5|medium|0
KSDY|SDY|Sidney|US|US-MT|Sidney - Richland Regional Airport|47.705|-104.194|4|medium|1
KSEA|SEA|Seattle|US|US-WA|Seattle–Tacoma International Airport|47.448|-122.310|0|large|1
KSEE|SEE|San Diego/El Cajon|US|US-CA|Gillespie Field|32.826|-116.972|6|small|0
KSEF|SEF|Sebring|US|US-FL|Sebring Regional Airport|27.456|-81.342|3|small|0
KSEG|SEG|Selinsgrove|US|US-PA|Penn Valley Airport|40.821|-76.864|4|small|0
KSEM|SEM|Selma|US|US-AL|Craig Field|32.344|-86.988|4|small|0
KSEP|SEP|Stephenville|US|US-TX|Stephenville Clark Regional Airport|32.215|-98.178|4|small|0
KSEQ||Seguin|US|US-TX|Randolph Air Force Base Auxiliary Airport|29.564|-97.903|6|small|0
KSET||St Charles|US|US-MO|St Charles County Regional Airport/Smartt Field|38.930|-90.430|5|small|0
KSEZ|SDX|Sedona|US|US-AZ|Sedona Airport|34.849|-111.788|5|small|0
KSFB|SFB|Orlando|US|US-FL|Orlando Sanford International Airport|28.774|-81.235|5|large|1
KSFF|SFF|Spokane|US|US-WA|Felts Field|47.683|-117.322|6|medium|0
KSFM|SFM|Sanford|US|US-ME|Sanford Seacoast Regional Airport|43.394|-70.708|5|small|0
KSFO|SFO|San Francisco|US|US-CA|San Francisco International Airport|37.620|-122.375|1|large|1
KSFQ||Suffolk|US|US-VA|Suffolk Executive Airport|36.682|-76.602|6|small|0
KSFY||Savanna|US|US-IL|Tri Township Airport|42.046|-90.108|5|small|0
KSFZ|SFZ|Pawtucket|US|US-RI|North Central State Airport|41.921|-71.491|5|small|0
KSGF|SGF|Springfield|US|US-MO|Springfield Branson National Airport|37.245|-93.389|2|medium|1
KSGH|SGH|Springfield|US|US-OH|Springfield-Beckley Municipal Airport|39.840|-83.840|5|medium|0
KSGJ|UST|St Augustine|US|US-FL|Northeast Florida Regional Airport|29.959|-81.340|4|medium|1
KSGR|SGR|Houston|US|US-TX|Sugar Land Regional Airport|29.622|-95.657|6|medium|0
KSGS||South St Paul|US|US-MN|South St Paul Municipal Airport/Richard E Fleming Field|44.857|-93.033|7|small|0
KSGT|SGT|Stuttgart|US|US-AR|Stuttgart Municipal Airport / Carl Humphrey Field|34.599|-91.575|4|small|0
KSGU|SGU|St George|US|US-UT|St George Regional Airport|37.036|-113.510|4|medium|1
KSHD|SHD|Weyers Cave|US|US-VA|Shenandoah Valley Regional Airport|38.264|-78.896|4|medium|1
KSHL||Sheldon|US|US-IA|Sheldon Regional Airport|43.208|-95.833|5|small|0
KSHN|SHN|Shelton|US|US-WA|Sanderson Field|47.234|-123.148|5|small|0
KSHR|SHR|Sheridan|US|US-WY|Sheridan County Airport|44.769|-106.980|2|medium|1
KSHV|SHV|Shreveport|US|US-LA|Shreveport Regional Airport|32.445|-93.827|2|medium|1
KSIF||Stoneville|US|US-NC|Rockingham County NC Shiloh Airport|36.437|-79.851|5|small|0
KSIK|SIK|Sikeston|US|US-MO|Sikeston Memorial Municipal Airport|36.899|-89.562|5|small|0
KSIY|SIY|Montague|US|US-CA|Siskiyou County Airport|41.781|-122.468|4|small|0
KSJC|SJC|San Jose|US|US-CA|Mineta San Jose International Airport|37.362|-121.929|4|large|1
KSJN|SJN|St Johns|US|US-AZ|St Johns Industrial Air Park|34.519|-109.379|4|small|0
KSJS||Debord|US|US-KY|Big Sandy Regional Airport|37.751|-82.637|4|small|0
KSJT|SJT|San Angelo|US|US-TX|San Angelo Regional Mathis Field|31.358|-100.496|3|medium|1
KSJX||Beaver Island|US|US-MI|Beaver Island Airport|45.692|-85.567|5|small|1
KSKA|SKA|Spokane|US|US-WA|Fairchild Air Force Base|47.615|-117.656|6|medium|0
KSKF|SKF|San Antonio|US|US-TX|Lackland Air Force Base|29.384|-98.581|5|medium|0
KSKX|TSM|Taos|US|US-NM|Taos Regional Airport|36.452|-105.677|3|medium|1
KSLB|SLB|Storm Lake|US|US-IA|Storm Lake Municipal Airport|42.597|-95.241|5|small|0
KSLC|SLC|Salt Lake City|US|US-UT|Salt Lake City International Airport|40.789|-111.980|1|large|1
KSLE|SLE|Salem|US|US-OR|Salem-Willamette Valley Airport/McNary Field|44.910|-123.003|3|medium|1
KSLG|SLG|Siloam Springs|US|US-AR|Smith Field|36.192|-94.490|6|small|0
KSLH||Cheboygan|US|US-MI|Cheboygan County Airport|45.654|-84.519|6|small|0
KSLI||Los Alamitos|US|US-CA|Los Alamitos Army Air Field|33.791|-118.050|6|medium|0
KSLK|SLK|Saranac Lake|US|US-NY|Adirondack Regional Airport|44.387|-74.205|3|medium|1
KSLN|SLN|Salina|US|US-KS|Salina Municipal Airport|38.791|-97.652|3|medium|1
KSLO|SLO|Salem|US|US-IL|Salem–Leckrone Airport|38.643|-88.964|3|small|0
KSLR|SLR|Sulphur Springs|US|US-TX|Sulphur Springs Municipal Airport|33.160|-95.621|5|small|0
KSMD|SMD|Fort Wayne|US|US-IN|Smith Field|41.143|-85.153|6|small|0
KSME|SME|Somerset|US|US-KY|Lake Cumberland Regional Airport|37.053|-84.616|5|medium|0
KSMF|SMF|Sacramento|US|US-CA|Sacramento International Airport|38.695|-121.591|2|large|1
KSMN|SMN|Salmon|US|US-ID|Lemhi County Airport|45.122|-113.882|3|medium|1
KSMO|SMO|Santa Monica|US|US-CA|Santa Monica Municipal Airport|34.016|-118.451|6|medium|0
KSMQ||Somerville|US|US-NJ|Somerset Airport|40.626|-74.670|5|small|0
KSMS|SUM|Sumter|US|US-SC|Sumter Airport|33.995|-80.361|6|small|0
KSMX|SMX|Santa Maria|US|US-CA|Santa Maria Public Airport Captain G Allan Hancock Field|34.899|-120.457|5|medium|1
KSNA|SNA|Santa Ana|US|US-CA|John Wayne Orange County International Airport|33.675|-117.869|4|large|1
KSNC||Chester|US|US-CT|Chester Airport|41.384|-72.506|5|small|0
KSNH||Savannah|US|US-TN|Savannah Hardin County Airport|35.170|-88.216|4|small|0
KSNK|SNK|Snyder|US|US-TX|Winston Field|32.690|-100.949|4|small|0
KSNL|SNL|Shawnee|US|US-OK|Shawnee Regional Airport|35.358|-96.943|5|small|0
KSNS|SNS|Salinas|US|US-CA|Salinas Municipal Airport|36.663|-121.606|3|medium|0
KSNY|SNY|Sidney|US|US-NE|Sidney Municipal Airport Lloyd W Carr Field|41.101|-102.985|4|medium|0
KSOA||Sonora|US|US-TX|Sonora Municipal Airport|30.586|-100.649|5|medium|0
KSOP|SOP|Carthage|US|US-NC|Moore County Airport|35.237|-79.389|4|small|0
KSOW|SOW|Show Low|US|US-AZ|Show Low Regional Airport|34.264|-110.007|3|medium|1
KSPA|SPA|Spartanburg|US|US-SC|Spartanburg Downtown Memorial Airport|34.916|-81.956|5|small|0
KSPB||Scappoose|US|US-OR|Scappoose Industrial Airpark|45.771|-122.862|6|small|0
KSPF|SPF|Spearfish|US|US-SD|Black Hills Airport-Clyde Ice Field|44.480|-103.783|4|small|0
KSPG|SPG|St Petersburg|US|US-FL|Albert Whitted Airport|27.765|-82.627|5|small|0
KSPI|SPI|Springfield|US|US-IL|Abraham Lincoln Capital Airport|39.844|-89.678|3|medium|1
KSPK||Spanish Fork|US|US-UT|Spanish Fork Municipal Airport/Woodhouse Field|40.145|-111.668|6|small|0
KSPS|SPS|Wichita Falls|US|US-TX|Wichita Falls Municipal Airport / Sheppard Air Force Base|33.989|-98.492|3|medium|1
KSPW|SPW|Spencer|US|US-IA|Spencer Municipal Airport|43.166|-95.203|2|small|0
KSQI|SQI|Rock Falls|US|US-IL|Whiteside County Airport - Joseph H Bittorf Field|41.742|-89.674|4|small|0
KSQL|SQL|San Carlos|US|US-CA|San Carlos Airport|37.513|-122.251|6|medium|1
KSRB||Sparta|US|US-TN|Upper Cumberland Regional Airport|36.056|-85.531|4|small|0
KSRC|SRC|Searcy|US|US-AR|Searcy Municipal Airport|35.211|-91.738|4|small|0
KSRE||Seminole|US|US-OK|Seminole Municipal Airport|35.275|-96.675|6|small|0
KSRQ|SRQ|Sarasota/Bradenton|US|US-FL|Sarasota Bradenton International Airport|27.395|-82.554|5|large|1
KSRR|RUI|Alto|US|US-NM|Sierra Blanca Regional Airport|33.463|-105.535|4|medium|0
KSSC|SSC|Sumter|US|US-SC|Shaw Air Force Base|33.973|-80.471|4|medium|0
KSSF|SSF|San Antonio|US|US-TX|Stinson Municipal Airport|29.337|-98.471|6|medium|0
KSSI|SSI|St Simons Island|US|US-GA|St Simons Island Airport|31.152|-81.391|4|medium|0
KSTC|STC|Saint Cloud|US|US-MN|Saint Cloud Regional Airport|45.547|-94.060|3|medium|1
KSTE|STE|Stevens Point|US|US-WI|Stevens Point Municipal Airport|44.545|-89.530|4|small|0
KSTF||Starkville|US|US-MS|George M Bryan Airport|33.433|-88.849|5|small|0
KSTJ|STJ|St Joseph|US|US-MO|Rosecrans Memorial Airport|39.772|-94.910|4|medium|0
KSTK|STK|Sterling|US|US-CO|Sterling Municipal Airport|40.613|-103.264|5|small|0
KSTL|STL|St Louis|US|US-MO|St. Louis Lambert International Airport|38.749|-90.370|1|large|1
KSTP|STP|Saint Paul|US|US-MN|Saint Paul Downtown Holman Field|44.935|-93.060|7|medium|0
KSTS|STS|Santa Rosa|US|US-CA|Charles M. Schulz Sonoma County Airport|38.509|-122.813|4|medium|1
KSUA|SUA|Stuart|US|US-FL|Witham Field|27.182|-80.221|4|small|0
KSUE|SUE|Sturgeon Bay|US|US-WI|Door County Cherryland Airport|44.844|-87.422|5|small|0
KSUN|SUN|Hailey|US|US-ID|Friedman Memorial Airport|43.504|-114.296|3|medium|1
KSUO||Rosebud|US|US-SD|Rosebud Sioux Tribal Airport|43.258|-100.860|5|small|0
KSUS|SUS|St Louis|US|US-MO|Spirit of St Louis Airport|38.662|-90.652|5|medium|0
KSUT||Southport|US|US-NC|Cape Fear Regional Jetport / Howie Franklin Field Airport|33.929|-78.075|5|small|0
KSUU|SUU|Fairfield|US|US-CA|Travis Air Force Base|38.263|-121.927|4|medium|0
KSUW|SUW|Superior|US|US-WI|Richard I Bong Memorial Airport|46.689|-92.095|6|small|0
KSUX|SUX|Sioux City|US|US-IA|Sioux Gateway Airport / Brigadier General Bud Day Field|42.398|-96.382|3|medium|1
KSUZ||Bryant|US|US-AR|Saline County Regional Airport|34.591|-92.479|5|medium|0
KSVC|SVC|Silver City|US|US-NM|Grant County Airport|32.637|-108.155|4|medium|1
KSVE|SVE|Susanville|US|US-CA|Susanville Municipal Airport|40.376|-120.573|3|small|0
KSVH|SVH|Statesville|US|US-NC|Statesville Regional Airport|35.765|-80.954|5|small|0
KSVN|SVN|Savannah|US|US-GA|Hunter Army Air Field|32.010|-81.146|6|medium|0
KSVR||Salt Lake City|US|US-UT|South Valley Regional Airport|40.619|-111.993|6|medium|0
KSWF|SWF|Newburgh|US|US-NY|New York Stewart International Airport|41.504|-74.109|6|medium|1
KSWO|SWO|Stillwater|US|US-OK|Stillwater Regional Airport|36.162|-97.086|5|medium|1
KSWW|SWW|Sweetwater|US|US-TX|Avenger Field|32.467|-100.467|5|small|0
KSXK||Maurice|US|US-IA|Sioux County Regional Airport|42.986|-96.161|4|small|0
KSXS||Fort Rucker|US|US-AL|Shell Army Heliport|31.363|-85.849|7|heliport|0
KSXU||Santa Rosa|US|US-NM|Santa Rosa Route 66 Airport|34.934|-104.643|4|small|0
KSYF||St Francis|US|US-KS|Cheyenne County Municipal Airport|39.761|-101.796|5|small|0
KSYI|SYI|Shelbyville|US|US-TN|Bomar Field / Shelbyville Municipal Airport|35.560|-86.442|5|small|0
KSYM||Morehead|US|US-KY|Morehead-Rowan County Clyde A. Thomas Regional Airport|38.215|-83.588|5|small|0
KSYN|SYN|Dennison|US|US-MN|Stanton Airfield|44.476|-93.017|6|small|0
KSYR|SYR|Syracuse|US|US-NY|Syracuse Hancock International Airport|43.111|-76.106|2|large|1
KSZL|SZL|Knob Noster|US|US-MO|Whiteman Air Force Base|38.730|-93.548|3|medium|0
KSZT||Sandpoint|US|US-ID|Sandpoint Airport|48.300|-116.560|4|small|0
KSZY||Selmer|US|US-TN|Robert Sibley Airport|35.203|-88.498|5|small|0
KT20||Gonzales|US|US-TX|Roger M Dreyer Memorial Airport|29.529|-97.464|4|small|0
KT35||Cameron|US|US-TX|Cameron Municipal Airpark|30.879|-96.971|6|small|0
KT41||La Porte|US|US-TX|La Porte Municipal Airport|29.669|-95.064|6|small|0
KT69||Sinton|US|US-TX|Alfred C 'Bubba' Thomas Airport|28.039|-97.542|6|small|0
KT74||Taylor|US|US-TX|Taylor Municipal Airport|30.573|-97.443|5|small|0
KT78||Liberty|US|US-TX|Liberty Municipal Airport|30.078|-94.699|5|small|0
KT82||Fredericksburg|US|US-TX|Gillespie County Airport|30.243|-98.909|5|small|0
KT89||Lajitas|US|US-TX|Lajitas International Airport|29.278|-103.687|3|small|1
KTAD|TAD|Trinidad|US|US-CO|Perry Stokes Airport|37.259|-104.341|3|small|0
KTAN||Taunton|US|US-MA|Taunton Municipal King Field|41.874|-71.017|5|small|0
KTAZ||Taylorville|US|US-IL|Taylorville Municipal Airport|39.534|-89.328|5|small|0
KTBN|TBN|Fort Leonard Wood|US|US-MO|Waynesville-St. Robert Regional Airport-Forney Field|37.742|-92.141|4|medium|1
KTBR|TBR|Statesboro|US|US-GA|Statesboro Bulloch County Airport|32.483|-81.737|4|small|0
KTBX||Shoshoni|US|US-WY|Shoshoni Municipal Airport|43.251|-108.121|5|small|0
KTCC|TCC|Tucumcari|US|US-NM|Tucumcari Municipal Airport|35.183|-103.603|2|medium|0
KTCL|TCL|Tuscaloosa|US|US-AL|Tuscaloosa National Airport|33.221|-87.611|4|medium|0
KTCM|TCM|Tacoma|US|US-WA|McChord Air Force Base|47.138|-122.476|5|medium|0
KTCS|TCS|Truth or Consequences|US|US-NM|Truth or Consequences Municipal Airport|33.237|-107.272|2|medium|0
KTCY||Tracy|US|US-CA|Tracy Municipal Airport|37.689|-121.442|6|small|0
KTDF||Timberlake|US|US-NC|Raleigh Regional Airport at Person County|36.285|-78.984|4|small|0
KTDO|TDO|Toledo|US|US-WA|Ed Carlson Memorial Field South Lewis County Airport|46.477|-122.806|3|small|0
KTDZ|TDZ|Toledo|US|US-OH|Toledo Executive Airport|41.565|-83.482|5|small|0
KTEB|TEB|Teterboro|US|US-NJ|Teterboro Airport|40.850|-74.061|6|medium|1
KTEW||Mason|US|US-MI|Mason Jewett Field|42.566|-84.423|5|small|0
KTEX|TEX|Telluride|US|US-CO|Telluride Regional Airport|37.954|-107.908|3|medium|1
KTFP||Aransas Pass|US|US-TX|Ingleside Regional Airport|27.913|-97.212|6|small|0
KTGI||Tangier|US|US-VA|Tangier Island Airport|37.825|-75.998|5|small|0
KTHA|THA|Tullahoma|US|US-TN|Tullahoma Regional Airport William Northern Field|35.380|-86.246|4|small|0
KTHM|THM|Thompson Falls|US|US-MT|Thompson Falls Airport|47.574|-115.281|6|small|0
KTHV|THV|Thomasville|US|US-PA|York Airport|39.917|-76.873|5|small|0
KTIF||Thedford|US|US-NE|Thomas County Airport|41.963|-100.570|4|small|0
KTIK|TIK|Oklahoma City|US|US-OK|Tinker Air Force Base|35.415|-97.387|6|medium|0
KTIP||Rantoul|US|US-IL|Rantoul National Aviation Center - Frank Elliot field|40.294|-88.142|5|small|0
KTIW|TIW|Tacoma|US|US-WA|Tacoma Narrows Airport|47.267|-122.577|6|medium|1
KTIX|TIX|Titusville|US|US-FL|Space Coast Regional Airport|28.515|-80.799|6|medium|0
KTKC||Tracy|US|US-MN|Tracy Municipal Airport|44.249|-95.607|5|small|0
KTKI|DTX|Dallas|US|US-TX|McKinney National Airport|33.178|-96.591|5|small|0
KTKV||Tomahawk|US|US-WI|Tomahawk Regional Airport|45.469|-89.806|5|small|0
KTKX|KNT|Kennett|US|US-MO|Kennett Memorial Airport|36.226|-90.037|4|small|0
KTLH|TLH|Tallahassee|US|US-FL|Tallahassee International Airport|30.401|-84.354|2|medium|1
KTMA|TMA|Tifton|US|US-GA|Henry Tift Myers Airport|31.429|-83.489|5|small|0
KTMB|TMB|Miami|US|US-FL|Miami Executive Airport|25.648|-80.433|5|medium|0
KTME||Houston|US|US-TX|Houston Executive Airport|29.807|-95.898|5|small|0
KTMK|OTK|Tillamook|US|US-OR|Tillamook Airport|45.418|-123.814|4|small|0
KTMT|ASQ|Austin|US|US-NV|Austin Airport|39.468|-117.198|3|small|0
KTNU|TNU|Newton|US|US-IA|Newton Municipal Airport|41.674|-93.022|5|small|0
KTOA|TOA|Torrance|US|US-CA|Zamperini Field|33.803|-118.340|6|small|0
KTOB||Dodge Center|US|US-MN|Dodge Center Airport|44.018|-92.831|6|small|0
KTOC|TOC|Toccoa|US|US-GA|Toccoa Airport - R.G. Letourneau Field|34.594|-83.296|4|small|0
KTOI|TOI|Troy|US|US-AL|Troy Municipal Airport at N Kenneth Campbell Field|31.860|-86.012|4|medium|0
KTOL|TOL|Toledo|US|US-OH|Eugene F. Kranz Toledo Express Airport|41.587|-83.808|3|medium|1
KTOP|TOP|Topeka|US|US-KS|Philip Billard Municipal Airport|39.070|-95.623|3|medium|0
KTOR|TOR|Torrington|US|US-WY|Torrington Municipal Airport|42.064|-104.153|5|small|0
KTPA|TPA|Tampa|US|US-FL|Tampa International Airport|27.976|-82.533|2|large|1
KTPF|TPF|Tampa|US|US-FL|Peter O Knight Airport|27.916|-82.449|7|small|0
KTPH|TPH|Tonopah|US|US-NV|Tonopah Airport|38.060|-117.087|2|medium|0
KTPL|TPL|Temple|US|US-TX|Draughon Miller Central Texas Regional Airport|31.152|-97.408|5|medium|0
KTQE||Tekamah|US|US-NE|Tekamah Municipal Airport|41.764|-96.178|4|small|0
KTQH||Tahlequah|US|US-OK|Tahlequah Municipal Airport|35.929|-95.005|5|small|0
KTQK||Scott City|US|US-KS|Scott City Municipal Airport|38.474|-100.885|4|small|0
KTRI|TRI|Blountville|US|US-TN|Tri-Cities Regional TN/VA Airport|36.475|-82.407|3|medium|1
KTRK|TKF|Truckee|US|US-CA|Truckee Tahoe Airport|39.319|-120.141|5|medium|1
KTRL|TRL|Terrell|US|US-TX|Terrell Municipal Airport|32.709|-96.267|5|small|0
KTRM|TRM|Palm Springs|US|US-CA|Jacqueline Cochran Regional Airport|33.627|-116.160|3|medium|0
KTSP|TSP|Tehachapi|US|US-CA|Tehachapi Municipal Airport|35.135|-118.439|5|small|0
KTTA||Sanford|US|US-NC|Raleigh Executive Jetport|35.584|-79.101|5|small|0
KTTD|TTD|Portland|US|US-OR|Portland Troutdale Airport|45.549|-122.401|6|medium|0
KTTF||Monroe|US|US-MI|Custer Airport|41.940|-83.435|5|small|0
KTTN|TTN|Ewing Township|US|US-NJ|Trenton Mercer Airport|40.277|-74.813|4|medium|1
KTTS||Titusville|US|US-FL|Space Florida Launch and Landing Facility|28.615|-80.695|6|medium|0
KTUL|TUL|Tulsa|US|US-OK|Tulsa International Airport|36.197|-95.886|2|large|1
KTUP|TUP|Tupelo|US|US-MS|Tupelo Regional Airport|34.268|-88.770|3|medium|1
KTUS|TUS|Tucson|US|US-AZ|Tucson International Airport|32.115|-110.938|2|large|1
KTVC|TVC|Traverse City|US|US-MI|Cherry Capital Airport|44.741|-85.582|3|medium|1
KTVF|TVF|Thief River Falls|US|US-MN|Thief River Falls Regional Airport|48.066|-96.185|4|medium|1
KTVI|TVI|Thomasville|US|US-GA|Thomasville Regional Airport|30.902|-83.881|5|small|0
KTVK||Centerville|US|US-IA|Centerville Municipal Airport|40.684|-92.901|4|small|0
KTVL|TVL|South Lake Tahoe|US|US-CA|Lake Tahoe Airport|38.894|-119.995|4|medium|0
KTVR||Tallulah|US|US-LA|Vicksburg Tallulah Regional Airport|32.352|-91.028|4|small|0
KTVY||Tooele|US|US-UT|Bolinder Field Tooele Valley Airport|40.612|-112.351|5|small|0
KTWF|TWF|Twin Falls|US|US-ID|Joslin Field Magic Valley Regional Airport|42.482|-114.488|3|medium|1
KTWM||Two Harbors|US|US-MN|Richard B Helgeson Airport|47.049|-91.745|5|small|0
KTWT||Sturgis|US|US-KY|Sturgis Municipal Airport|37.541|-87.952|5|small|0
KTXK|TXK|Texarkana|US|US-AR|Texarkana Regional Airport (Webb Field)|33.454|-93.991|3|medium|1
KTXW||Weslaco|US|US-TX|Mid Valley International Airport|26.178|-97.973|6|small|0
KTYL|TYZ|Taylor|US|US-AZ|Taylor Airport|34.453|-110.115|6|small|0
KTYQ||Indianapolis|US|US-IN|Indianapolis Executive Airport|40.031|-86.251|5|small|0
KTYR|TYR|Tyler|US|US-TX|Tyler Pounds Regional Airport|32.354|-95.402|4|medium|1
KTYS|TYS|Knoxville/Maryville|US|US-TN|McGhee Tyson Airport|35.811|-83.994|2|large|1
KTZR||Columbus|US|US-OH|Bolton Field|39.901|-83.137|5|small|0
KTZV||Tompkinsville|US|US-KY|Tompkinsville Monroe County Airport|36.729|-85.652|9|small|0
KU14|NPH|Nephi|US|US-UT|J. Randy McKnight Nephi Municipal Airport|39.737|-111.870|4|small|0
KU52||Beaver|US|US-UT|Beaver Municipal Airport|38.231|-112.675|5|small|0
KU68||Cowley|US|US-WY|North Big Horn County Airport|44.912|-108.443|4|small|0
KU69||Duchesne|US|US-UT|Duchesne Municipal Airport|40.192|-110.381|4|small|0
KU78||Soda Springs|US|US-ID|Allen H Tigert Airport|42.642|-111.580|4|small|0
KU96||Halls Crossing|US|US-UT|Cal Black Memorial Airport|37.435|-110.564|4|small|0
KUAO||Aurora|US|US-OR|Aurora State Airport|45.247|-122.770|5|medium|0
KUBE||Cumberland|US|US-WI|Cumberland Municipal Airport|45.506|-91.980|6|small|0
KUCP||New Castle|US|US-PA|New Castle Municipal Airport|41.025|-80.413|5|small|0
KUCY|UCY|Union City|US|US-TN|Everett-Stewart Regional Airport|36.382|-88.985|4|small|0
KUDG||Darlington|US|US-SC|Darlington County Airport|34.449|-79.890|4|small|0
KUES|UES|Waukesha|US|US-WI|Waukesha County Airport|43.041|-88.237|6|small|0
KUGN|UGN|Chicago/Waukegan|US|US-IL|Waukegan National Airport|42.422|-87.868|5|small|0
KUIL|UIL|Quillayute|US|US-WA|Quillayute Airport|47.937|-124.563|3|small|0
KUIN|UIN|Quincy|US|US-IL|Quincy Regional Airport Baldwin Field|39.943|-91.195|3|medium|1
KUKF|IKB|North Wilkesboro|US|US-NC|Wilkes County Airport|36.223|-81.098|5|small|0
KUKI|UKI|Ukiah|US|US-CA|Ukiah Municipal Airport|39.126|-123.201|3|medium|0
KUKL||Burlington|US|US-KS|Coffey County Airport|38.303|-95.725|5|small|0
KUKT|UKT|Quakertown|US|US-PA|Quakertown Airport|40.435|-75.382|6|small|0
KULM|ULM|New Ulm|US|US-MN|New Ulm Municipal Airport|44.320|-94.502|5|small|0
KULS||Ulysses|US|US-KS|Ulysses Airport|37.604|-101.374|6|small|0
KUMP||Indianapolis|US|US-IN|Indianapolis Metropolitan Airport|39.935|-86.045|6|small|0
KUNI|ATO|Albany|US|US-OH|Ohio University Airport|39.212|-82.229|4|small|0
KUNO||Pomona|US|US-MO|West Plains Regional Airport|36.878|-91.903|3|small|0
KUNU|UNU|Juneau|US|US-WI|Dodge County Airport|43.427|-88.703|4|small|0
KUNV|SCE|State College|US|US-PA|State College Regional Airport|40.849|-77.849|3|medium|1
KUOX|UOX|Oxford|US|US-MS|University Oxford Airport|34.384|-89.537|4|medium|0
KUSE||Wauseon|US|US-OH|Fulton County Airport|41.610|-84.127|6|small|0
KUTA|UTM|Tunica|US|US-MS|Tunica Municipal Airport|34.685|-90.348|5|small|0
KUTS|HTV|Huntsville|US|US-TX|Huntsville Regional Airport|30.747|-95.587|4|medium|0
KUUU|NPT|Newport|US|US-RI|Newport State Airport|41.532|-71.281|5|medium|1
KUUV||Sullivan|US|US-MO|Sullivan Regional Airport|38.234|-91.164|5|small|0
KUVA|UVA|Uvalde|US|US-TX|Garner Field|29.211|-99.744|4|small|0
KUWL||New Castle|US|US-IN|New Castle-Henry County Municipal Airport|39.876|-85.326|5|small|0
KUXL||Sulphur|US|US-LA|Southland Field|30.131|-93.376|6|small|0
KUYF||London|US|US-OH|Madison County Airport|39.933|-83.462|4|small|0
KUZA|RKH|Rock Hill|US|US-SC|Rock Hill - York County Airport|34.988|-81.057|5|small|0
KVAD|VAD|Valdosta|US|US-GA|Moody Air Force Base|30.968|-83.193|5|medium|0
KVAY|LLY|Lumberton|US|US-NJ|South Jersey Regional Airport|39.943|-74.846|5|small|0
KVBG|VBG|Lompoc|US|US-CA|Vandenberg Space Force Base|34.737|-120.584|6|medium|0
KVBT||Bentonville|US|US-AR|Bentonville Municipal-Louise M Thaden Field|36.346|-94.219|7|small|0
KVBW||Bridgewater|US|US-VA|Bridgewater Air Park|38.367|-78.960|6|small|0
KVCB||Vacaville|US|US-CA|Nut Tree Airport|38.377|-121.962|6|small|0
KVCT|VCT|Victoria|US|US-TX|Victoria Regional Airport|28.853|-96.919|3|medium|1
KVCV|VCV|Victorville|US|US-CA|Southern California Logistics Airport|34.597|-117.383|5|small|0
KVDF||Tampa|US|US-FL|Tampa Executive Airport|28.014|-82.345|6|small|0
KVDI|VDI|Vidalia|US|US-GA|Vidalia Regional Airport|32.193|-82.371|4|small|0
KVEL|VEL|Vernal|US|US-UT|Vernal Regional Airport|40.436|-109.512|3|medium|1
KVER||Boonville|US|US-MO|Jesse Viertel Memorial Airport|38.947|-92.683|5|small|0
KVES||Versailles|US|US-OH|Darke County Airport|40.204|-84.532|4|small|0
KVGC||Hamilton|US|US-NY|Hamilton Municipal Airport|42.844|-75.561|5|small|0
KVGT|VGT|Las Vegas|US|US-NV|North Las Vegas Airport|36.209|-115.194|6|medium|0
KVHN|VHN|Van Horn|US|US-TX|Culberson County Airport|31.058|-104.784|4|small|0
KVIH|VIH|Vichy|US|US-MO|Rolla National Airport|38.127|-91.770|3|small|0
KVIS|VIS|Visalia|US|US-CA|Visalia Municipal Airport|36.319|-119.393|5|medium|0
KVJI|VJI|Abingdon|US|US-VA|Virginia Highlands Airport|36.687|-82.033|4|small|0
KVKS|VKS|Vicksburg|US|US-MS|Vicksburg Municipal Airport|32.239|-90.928|6|small|0
KVLA|VLA|Vandalia|US|US-IL|Vandalia Municipal Airport|38.992|-89.166|9|small|0
KVLD|VLD|Valdosta|US|US-GA|Valdosta Regional Airport|30.782|-83.277|3|medium|1
KVLL||Troy|US|US-MI|Oakland Troy Airport|42.543|-83.178|6|small|0
KVMR||Vermillion|US|US-SD|Harold Davidson Field|42.765|-96.934|9|small|0
KVNC|VNC|Venice|US|US-FL|Venice Municipal Airport|27.071|-82.441|4|small|0
KVNW||Van Wert|US|US-OH|Van Wert County Airport|40.865|-84.609|5|small|0
KVNY|VNY|Van Nuys|US|US-CA|Van Nuys Airport|34.210|-118.490|6|medium|0
KVOK|VOK|Camp Douglas|US|US-WI|Volk Field|43.939|-90.253|4|medium|0
KVPC||Cartersville|US|US-GA|Cartersville Airport|34.123|-84.849|5|small|0
KVPS|VPS|Valparaiso|US|US-FL|Destin-Fort Walton Beach Airport|30.481|-86.516|6|medium|1
KVPZ|VPZ|Valparaiso|US|US-IN|Porter County Municipal Airport|41.454|-87.007|4|medium|0
KVQQ|VQQ|Jacksonville|US|US-FL|Cecil Airport|30.219|-81.877|5|medium|0
KVRB|VRB|Vero Beach|US|US-FL|Vero Beach Regional Airport|27.656|-80.418|3|medium|1
KVSF|VSF|North Springfield|US|US-VT|Hartness State Airport|43.344|-72.517|5|small|0
KVTA||Newark|US|US-OH|Newark Heath Airport|40.025|-82.462|5|small|0
KVTI||Vinton|US|US-IA|Vinton Veterans Memorial Airpark|42.218|-92.026|5|small|0
KVTN|VTN|Valentine|US|US-NE|Miller Field|42.856|-100.549|2|medium|0
KVUJ||Albemarle|US|US-NC|Stanly County Airport|35.417|-80.151|5|small|0
KVUO||Vancouver|US|US-WA|Pearson Field|45.620|-122.656|7|small|0
KVVS||Connellsville|US|US-PA|Joseph A. Hardy Connellsville Airport|39.961|-79.658|5|small|0
KVVV||Ortonville|US|US-MN|Ortonville Municipal Airport/Martinson Field|45.306|-96.424|6|small|0
KVWU||Waskish|US|US-MN|Waskish Municipal Airport|48.154|-94.517|4|small|0
KVYS|VYS|Peru|US|US-IL|Illinois Valley Regional Airport Walter A Duncan Field|41.352|-89.153|4|small|0
KW22||Buckhannon|US|US-WV|Upshur County Regional Airport|39.000|-80.274|5|small|0
KW31||Kenbridge|US|US-VA|Lunenburg County Airport|36.960|-78.185|5|small|0
KW43||Hulett|US|US-WY|Hulett Municipal Airport|44.663|-104.568|4|small|0
KW63||Clarksville|US|US-VA|Lake Country Regional Airport|36.596|-78.560|4|medium|0
KW75||Saluda|US|US-VA|Hummel Field|37.602|-76.447|5|small|0
KW78||South Boston|US|US-VA|William M Tuck Airport|36.710|-78.848|6|small|0
KW81||Crewe|US|US-VA|Crewe Municipal Airport|37.181|-78.098|6|small|0
KW96||Quinton|US|US-VA|New Kent County Airport|37.503|-77.126|6|small|0
KWAL|WAL|Wallops Island|US|US-VA|Wallops Flight Facility Airport|37.941|-75.462|4|small|0
KWDG|WDG|Enid|US|US-OK|Enid Woodring Regional Airport|36.379|-97.791|7|small|0
KWDR|WDR|Winder|US|US-GA|Barrow County Airport|33.983|-83.667|5|small|0
KWHP|WHP|Pacoima|US|US-CA|Whiteman Airport|34.259|-118.413|7|small|0
KWJF|WJF|Lancaster|US|US-CA|General William J Fox Airfield|34.741|-118.219|5|medium|0
KWLD|WLD|Winfield / Arkansas City|US|US-KS|Strother Field|37.169|-97.038|4|small|0
KWMC|WMC|Winnemucca|US|US-NV|Winnemucca Municipal Airport|40.897|-117.806|2|medium|0
KWRB|WRB|Warner Robins|US|US-GA|Robins Air Force Base|32.640|-83.592|6|medium|0
KWRI|WRI|Wrightstown|US|US-NJ|Mc Guire Air Force Base|40.016|-74.592|5|medium|0
KWRL|WRL|Worland|US|US-WY|Worland Municipal Airport|43.966|-107.951|4|medium|0
KWST|WST|Westerly|US|US-RI|Westerly State Airport|41.350|-71.803|6|medium|1
KWVI|WVI|Watsonville|US|US-CA|Watsonville Municipal Airport|36.936|-121.790|5|small|0
KWVL|WVL|Waterville|US|US-ME|Waterville Robert Lafleur Airport|44.533|-69.675|5|small|0
KWWD|WWD|Wildwood|US|US-NJ|Cape May County Airport|39.008|-74.908|4|medium|0
KWWR|WWR|Woodward|US|US-OK|West Woodward Airport|36.438|-99.523|5|medium|0
KWYS|WYS|West Yellowstone|US|US-MT|Yellowstone Airport|44.688|-111.118|4|medium|1
KX07||Lake Wales|US|US-FL|Lake Wales Municipal Airport|27.894|-81.620|6|small|0
KX21||Titusville|US|US-FL|Arthur Dunn Air Park|28.623|-80.835|7|small|0
KX26||Sebastian|US|US-FL|Sebastian Municipal Airport|27.813|-80.496|6|small|0
KX59||Malabar|US|US-FL|Valkaria Airport|27.962|-80.560|6|small|0
KX60||Williston|US|US-FL|Williston Municipal Airport|29.354|-82.473|5|small|0
KXBP||Bridgeport|US|US-TX|Bridgeport Municipal Airport|33.175|-97.828|5|small|0
KXLL||Allentown|US|US-PA|Allentown Queen City Municipal Airport|40.570|-75.487|6|small|0
KXMR||Cocoa Beach|US|US-FL|Cape Canaveral SFS Skid Strip|28.468|-80.567|4|medium|0
KXNA|XNA|Fayetteville/Springdale/Rogers|US|US-AR|Northwest Arkansas National Airport|36.282|-94.307|5|medium|1
KXNI||Zuni|US|US-NM|Andrew Othole Memorial Airport|35.061|-108.938|5|small|0
KXNO||North|US|US-SC|North Air Force Auxillary Airfield|33.609|-81.083|6|small|0
KXNX||Gallatin|US|US-TN|Music City Executive Airport|36.375|-86.408|5|small|0
KXSA||Tappahannock|US|US-VA|Tappahannock-Essex County Airport|37.860|-76.894|5|small|0
KXVG||Longville|US|US-MN|Longville Municipal Airport|46.990|-94.204|5|small|0
KXWA|XWA|Williston|US|US-ND|Williston Basin International Airport|48.261|-103.751|2|medium|1
KY19||Mandan|US|US-ND|Mandan Municipal Airport|46.768|-100.894|7|small|0
KY23||Chetek|US|US-WI|Chetek Municipal Southworth Airport|45.306|-91.636|6|small|0
KY31|WBK|West Branch|US|US-MI|West Branch Community Airport|44.245|-84.180|5|small|0
KY50||Wautoma|US|US-WI|Wautoma Municipal Airport|44.042|-89.304|5|small|0
KY51||Viroqua|US|US-WI|Viroqua Municipal Airport|43.580|-90.900|5|small|0
KYIP|YIP|Detroit|US|US-MI|Willow Run Airport|42.238|-83.530|6|medium|0
KYKM|YKM|Yakima|US|US-WA|Yakima Air Terminal McAllister Field|46.568|-120.544|2|medium|1
KYKN|YKN|Yankton|US|US-SD|Chan Gurney Municipal Airport|42.917|-97.386|4|medium|0
KYNG|YNG|Youngstown/Warren|US|US-OH|Youngstown Warren Regional Airport|41.261|-80.679|4|medium|0
KZER||Pottsville|US|US-PA|Schuylkill County Joe Zerbey Airport|40.707|-76.373|5|small|0
KZPH|ZPH|Zephyrhills|US|US-FL|Zephyrhills Municipal Airport|28.228|-82.156|5|small|0
KZZV|ZZV|Zanesville|US|US-OH|Zanesville Municipal Airport|39.944|-81.892|3|medium|0
LAKU|KFZ|Kukës|AL|AL-07|Kukës International Airport|42.036|20.416|4|medium|0
LATI|TIA|Rinas|AL|AL-02|Tirana International Airport Mother Teresa|41.415|19.721|4|large|1
LBBG|BOJ|Burgas|BG|BG-02|Burgas Airport|42.570|27.515|3|large|1
LBGO|GOZ|Gorna Oryahovitsa|BG|BG-04|Gorna Oryahovitsa Airport|43.151|25.713|3|medium|0
LBIA|JAM|Bezmer|BG|BG-28|Bezmer Air Base|42.455|26.352|4|medium|0
LBPD|PDV|Plovdiv|BG|BG-16|Plovdiv International Airport|42.068|24.851|3|large|1
LBPG||Graf Ignatievo|BG|BG-16|Graf Ignatievo Air Base|42.290|24.714|6|medium|0
LBPL||Dolna Mitropoliya|BG|BG-15|Dolna Mitropoliya Air Base|43.452|24.502|3|medium|0
LBRS|ROU|Shtraklevo|BG|BG-18|Ruse Airport|43.695|26.057|9|small|0
LBSF|SOF|Sofia|BG|BG-22|Sofia Airport|42.696|23.418|2|large|1
LBWB||Balchik|BG|BG-08|Balchik Airfield|43.424|28.181|5|medium|0
LBWN|VAR|Varna|BG|BG-03|Varna Airport|43.232|27.825|4|large|1
LCEN|ECN|Tymbou (Kirklar)|CY|CY-02|Ercan International Airport|35.153|33.507|4|large|1
LCLK|LCA|Larnaca|CY|CY-04|Larnaca International Airport|34.875|33.625|2|large|1
LCNC|NIC|Lakatamia|CY|CY-02|UNFICYP Nicosia Airport Heliport|35.146|33.283|9|heliport|0
LCPH|PFO|Paphos|CY|CY-06|Paphos International Airport|34.718|32.486|3|large|1
LCRA|AKT|Akrotiri|CY|CY-XX|RAF Akrotiri|34.590|32.988|4|medium|0
LDDU|DBV|Dubrovnik|HR|HR-19|Dubrovnik Ruđer Bošković Airport|42.562|18.266|5|large|1
LDLO|LSZ|Mali Lošinj|HR|HR-08|Lošinj Airport|44.567|14.394|5|small|0
LDOS|OSI|Osijek(Klisa)|HR|HR-14|Osijek Airport|45.462|18.811|4|medium|1
LDPL|PUY|Pula|HR|HR-18|Pula Airport|44.894|13.922|3|large|1
LDRI|RJK|Rijeka(Omišalj)|HR|HR-08|Rijeka Airport|45.216|14.571|4|large|1
LDSB|BWK|Gornji Humac|HR|HR-17|Brač Airport|43.284|16.678|5|medium|1
LDSP|SPU|Split|HR|HR-17|Split Saint Jerome Airport|43.539|16.298|2|large|1
LDZA|ZAG|Velika Gorica|HR|HR-01|Zagreb Franjo Tuđman International Airport|45.743|16.069|1|large|1
LDZD|ZAD|Zadar|HR|HR-13|Zadar Airport|44.097|15.354|4|large|1
LEAB|ABC|Albacete|ES|ES-CM|Albacete Airport / Los Llanos Air Base|38.949|-1.864|3|medium|0
LEAG||Algeciras|ES|ES-AN|Algeciras Heliport|36.129|-5.441|7|heliport|1
LEAL|ALC|Alicante|ES|ES-VC|Alicante-Elche Miguel Hernández Airport|38.282|-0.558|2|large|1
LEAM|LEI|Almería|ES|ES-AN|Almería Airport|36.844|-2.370|3|medium|1
LEAO||Almagro|ES|ES-CM|Almagro Helicopter Airbase|38.952|-3.741|6|heliport|0
LEAS|OVD|Ranón|ES|ES-AS|Asturias Airport|43.564|-6.035|3|large|1
LEBA|ODB|Córdoba|ES|ES-AN|Córdoba Airport|37.842|-4.849|4|medium|1
LEBB|BIO|Bilbao|ES|ES-PV|Bilbao Airport|43.301|-2.911|2|large|1
LEBG|RGS|Burgos|ES|ES-CL|Burgos Airport|42.358|-3.621|4|medium|0
LEBL|BCN|Barcelona|ES|ES-CT|Josep Tarradellas Barcelona-El Prat Airport|41.297|2.078|1|large|1
LEBT||Bétera|ES|ES-VC|Basa Aérea de Valencia-Bétera|39.624|-0.473|6|heliport|0
LEBZ|BJZ|Badajoz|ES|ES-EX|Badajoz Airport|38.891|-6.821|4|medium|1
LECH|CDT|Castellón de la Plana|ES|ES-VC|Castellón-Costa Azahar Airport|40.214|0.073|3|medium|1
LECO|LCG|Culleredo|ES|ES-GA|A Coruña Airport|43.302|-8.377|1|medium|1
LECV||Colmenar Viejo|ES|ES-MD|Base Aérea de Colmenar Viejo|40.697|-3.763|6|heliport|0
LEDA|ILD|Lleida|ES|ES-CT|Lleida-Alguaire Airport|41.728|0.535|5|medium|1
LEEC||Dos Hermanas|ES|ES-AN|Base Aérea de El Copero|37.313|-5.999|6|heliport|0
LEGA||Armilla|ES|ES-AN|Armilla Air Base|37.133|-3.636|7|medium|0
LEGE|GRO|Girona|ES|ES-CT|Girona-Costa Brava Airport|41.905|2.762|3|large|1
LEGR|GRX|Granada|ES|ES-AN|F.G.L. Airport Granada-Jaén Airport|37.189|-3.777|3|medium|1
LEGT||Getafe|ES|ES-MD|Getafe Air Base|40.294|-3.724|7|medium|0
LEHC|HSK|Monflorite/Alcalá del Obispo|ES|ES-AR|Huesca-Pirineos Airport|42.076|-0.317|4|small|0
LEHI||Igualada|ES|ES-CT|Igualada Hospital Helipad|41.588|1.621|9|heliport|0
LEIB|IBZ|Ibiza (Eivissa)|ES|ES-IB|Ibiza Airport|38.873|1.373|3|large|1
LEJR|XRY|Jerez de la Frontera|ES|ES-AN|Jerez Airport|36.745|-6.060|4|medium|1
LELC|MJV|San Javier|ES|ES-MC|San Javier Airport|37.775|-0.812|4|medium|0
LELL||Sabadell|ES|ES-CT|Sabadell Airfield|41.521|2.105|6|small|0
LELN|LEN|La Virgen del Camino|ES|ES-CL|León Airport|42.591|-5.653|4|medium|1
LEMD|MAD|Madrid|ES|ES-MD|Adolfo Suárez Madrid–Barajas Airport|40.493|-3.572|0|large|1
LEMG|AGP|Málaga|ES|ES-AN|Málaga-Costa del Sol Airport|36.678|-4.500|4|large|1
LEMH|MAH|Mahón (Maó)|ES|ES-IB|Menorca Airport|39.863|4.219|3|large|1
LEMI|RMU|Corvera|ES|ES-MC|Region of Murcia International Airport|37.803|-1.125|6|large|1
LEMO|OZP|Morón|ES|ES-AN|Moron Air Base|37.175|-5.616|5|medium|0
LEPA|PMI|Palma de Mallorca|ES|ES-IB|Palma de Mallorca Airport|39.552|2.739|2|large|1
LEPP|PNA|Pamplona|ES|ES-NC|Pamplona Airport|42.770|-1.646|4|medium|1
LERI||Alcantarilla|ES|ES-MC|Alcantarilla Air Base|37.951|-1.230|6|medium|0
LERL|CQM|Ciudad Real|ES|ES-CM|Ciudad Real International Airport|38.856|-3.970|3|medium|0
LERS|REU|Reus|ES|ES-CT|Reus Airport|41.148|1.168|4|large|1
LERT|ROZ|Rota|ES|ES-AN|Rota Naval Station Airport|36.645|-6.349|6|medium|0
LESA|SLM|Salamanca|ES|ES-CL|Salamanca Airport|40.952|-5.502|4|medium|1
LESB||Marratxí|ES|ES-IB|Son Bonet Airfield|39.599|2.703|7|small|0
LESO|EAS|Hondarribia|ES|ES-PV|San Sebastián Airport|43.356|-1.791|5|medium|1
LEST|SCQ|Santiago de Compostela|ES|ES-GA|Santiago-Rosalía de Castro Airport|42.896|-8.415|4|large|1
LESU|LEU|La Seu d'Urgell Pyrenees and Andorra|ES|ES-CT|Pirineus - la Seu d'Urgel Airport|42.339|1.409|4|medium|1
LETL|TEV|Teruel|ES|ES-AR|Teruel Airport|40.410|-1.217|3|medium|0
LETO|TOJ|Madrid|ES|ES-MD|Madrid–Torrejón Airport / Torrejón Air Base|40.488|-3.457|6|medium|0
LEVC|VLC|Valencia|ES|ES-VC|Valencia Airport|39.489|-0.481|3|large|1
LEVD|VLL|Valladolid|ES|ES-CL|Valladolid Airport|41.706|-4.852|3|medium|1
LEVT|VIT|Alava|ES|ES-PV|Vitoria Airport|42.883|-2.724|5|medium|1
LEVX|VGO|Vigo|ES|ES-GA|Vigo Airport|42.232|-8.627|3|medium|1
LEXJ|SDR|Santander|ES|ES-CB|Seve Ballesteros-Santander Airport|43.427|-3.820|4|medium|1
LEZA||Verín|ES|ES-GA|C.I. de Laza Heliport|42.069|-7.475|9|heliport|0
LEZG|ZAZ|Zaragoza|ES|ES-AR|Zaragoza Airport|41.666|-1.042|3|large|1
LEZL|SVQ|Seville|ES|ES-AN|Seville Airport|37.418|-5.893|3|large|1
LFAC|CQF|Calais|FR|FR-HDF|Calais Marck Airport|50.962|1.955|4|medium|0
LFAQ|BYF|Albert|FR|FR-HDF|Albert Bray airport|49.970|2.694|3|small|0
LFAT|LTQ|Le Touquet-Paris-Plage|FR|FR-HDF|Le Touquet-Côte d'Opale Airport|50.518|1.622|3|medium|0
LFBA|AGF|Agen|FR|FR-NAQ|Agen La Garenne airport|44.174|0.593|3|medium|0
LFBC||Cazaux (La Teste-de-Buch)|FR|FR-NAQ|Cazaux (BA 120) Air Base|44.533|-1.125|5|medium|0
LFBD|BOD|Bordeaux|FR|FR-NAQ|Bordeaux–Mérignac Airport|44.829|-0.715|1|large|1
LFBE|EGC|Bergerac|FR|FR-NAQ|Bergerac Dordogne-Périgord airport|44.825|0.519|4|medium|1
LFBF||Toulouse/Francazal, Haute-Garonne|FR|FR-OCC|Toulouse-Francazal (BA 101) Air Base|43.546|1.367|6|medium|0
LFBG|CNG|Cognac/Châteaubernard|FR|FR-NAQ|Cognac-Châteaubernard (BA 709) Air Base|45.658|-0.318|4|medium|0
LFBH|LRH|La Rochelle|FR|FR-NAQ|La Rochelle Île de Ré Airport|46.179|-1.195|3|medium|1
LFBI|PIS|Poitiers/Biard|FR|FR-NAQ|Poitiers-Biard Airport|46.588|0.307|3|medium|1
LFBK|MCU|Lépaud, Creuse|FR|FR-NAQ|Montluçon-Guéret Airport|46.223|2.364|9|medium|0
LFBL|LIG|Limoges/Bellegarde|FR|FR-NAQ|Limoges Airport|45.863|1.179|3|medium|1
LFBM||Mont-de-Marsan|FR|FR-NAQ|Mont-de-Marsan (BA 118) Air Base|43.912|-0.507|4|medium|0
LFBN|NIT|Niort/Souché|FR|FR-NAQ|Niort - Marais Poitevin Airport|46.313|-0.395|5|medium|0
LFBO|TLS|Toulouse/Blagnac|FR|FR-OCC|Toulouse-Blagnac Airport|43.629|1.364|3|large|1
LFBP|PUF|Pau/Pyrénées (Uzein)|FR|FR-NAQ|Pau Pyrénées Airport|43.380|-0.419|5|medium|1
LFBS||Biscarrosse, Landes|FR|FR-NAQ|Biscarrosse Parentis Airfield|44.368|-1.134|9|small|0
LFBT|LDE|Tarbes/Lourdes/Pyrénées|FR|FR-OCC|Tarbes-Lourdes-Pyrénées Airport|43.179|-0.006|3|medium|1
LFBU|ANG|Angoulême|FR|FR-NAQ|Angoulême Brie-Champniers airport|45.729|0.221|5|medium|0
LFBX|PGX|Périgueux/Bassillac|FR|FR-NAQ|Périgueux-Bassillac Airport|45.198|0.816|5|medium|0
LFBY||Perigueux, Dordogne|FR|FR-NAQ|Dax Seyresse Airfield|43.689|-1.069|5|small|0
LFBZ|BIQ|Biarritz|FR|FR-NAQ|Biarritz Pays Basque airport|43.468|-1.523|4|medium|1
LFCG||Saint-Girons/Antichan|FR|FR-OCC|Aérodrome de Saint-Girons - Antichan|43.008|1.103|9|medium|0
LFCI|LBI|Albi|FR|FR-OCC|Albi Le Sequestre airport|43.914|2.113|9|medium|0
LFCK|DCM|Castres|FR|FR-OCC|Castres Mazamet Airport|43.556|2.289|5|medium|1
LFCR|RDZ|Rodez/Marcillac|FR|FR-OCC|Rodez–Aveyron Airport|44.408|2.483|3|medium|1
LFDB||Montauban|FR|FR-OCC|Aérodrome Morin - Védrines|44.026|1.378|9|small|0
LFDH||Auch|FR|FR-OCC|Auch Gers Airfield|43.684|0.600|4|medium|0
LFGA|CMR|Colmar|FR|FR-GES|Colmar Houssen airport|48.110|7.359|4|medium|0
LFGJ|DLE|Dole|FR|FR-BFC|Dole Tavaux Airport|47.039|5.428|5|medium|1
LFHP|LPY|Chaspuzac, Haute-Loire|FR|FR-ARA|Le Puy-Loudes Airfield|45.081|3.763|3|small|1
LFIG||Cassagnes-Bégonhès|FR|FR-OCC|Cassagnes-Bégonhès Airfield|44.178|2.515|9|small|0
LFJL|ETZ|Goin|FR|FR-GES|Metz-Nancy-Lorraine Airport|48.982|6.251|5|medium|1
LFJR|ANE|Angers|FR|FR-PDL|Angers Marcé airport|47.560|-0.312|4|medium|0
LFKB|BIA|Bastia|FR|FR-COR|Bastia-Poretta International airport|42.553|9.484|2|large|1
LFKC|CLY|Calvi|FR|FR-COR|Calvi Sainte Catherine Airport|42.530|8.793|4|medium|1
LFKF|FSC|Figari|FR|FR-COR|Figari Sud-Corse Airport|41.502|9.097|5|large|1
LFKJ|AJA|Ajaccio|FR|FR-COR|Ajaccio Napoléon Bonaparte airport|41.924|8.803|3|medium|1
LFKS|SOZ|Solenzara|FR|FR-COR|Solenzara (BA 126) Air Base|41.924|9.406|5|medium|0
LFLA|AUF|Auxerre|FR|FR-BFC|Auxerre Branches airport|47.850|3.497|9|medium|0
LFLB|CMF|Chambéry|FR|FR-ARA|Chambéry Aix les Bains airport|45.638|5.880|5|medium|1
LFLC|CFE|Clermont-Ferrand|FR|FR-ARA|Clermont-Ferrand Auvergne airport|45.787|3.169|2|large|1
LFLD|BOU|Bourges|FR|FR-CVL|Bourges airport|47.060|2.370|6|medium|0
LFLH||Châlon sur Saône|FR|FR-BFC|Chalon Champforgeuil Airfield|46.826|4.818|5|small|0
LFLL|LYS|Colombier-Saugnieu, Rhône|FR|FR-ARA|Lyon Saint-Exupéry Airport|45.726|5.090|3|large|1
LFLM||Charnay-lès-Mâcon, Saône-et-Loire|FR|FR-BFC|Mâcon-Charnay Airfield|46.295|4.796|4|medium|0
LFLN|SYT|L'Hôpital-le-Mercier, Saône-et-Loire|FR|FR-BFC|Saint-Yan Airport|46.414|4.014|4|medium|0
LFLP|NCY|Annecy|FR|FR-ARA|Annecy Meythet airport|45.929|6.099|6|medium|1
LFLQ||Montélimar, Drôme|FR|FR-ARA|Montélimar-Ancône Airfield|44.580|4.739|4|small|0
LFLS|GNB|Grenoble|FR|FR-ARA|Grenoble Alpes Isère Airport|45.363|5.329|4|medium|1
LFLU|VAF|Chabeuil, Drôme|FR|FR-ARA|Valence-Chabeuil Airport|44.922|4.970|5|medium|0
LFLV|VHY|Charmeil, Allier|FR|FR-ARA|Vichy-Charmeil Airport|46.170|3.404|5|medium|0
LFLW|AUR|Aurillac|FR|FR-ARA|Aurillac airport|44.891|2.422|4|medium|1
LFLX|CHR|Châteauroux|FR|FR-CVL|Châteauroux Déols airport|46.860|1.728|4|medium|0
LFLY|LYN|Chassieu, Lyon|FR|FR-ARA|Lyon Bron Airport|45.728|4.944|6|medium|0
LFMA||Aix en Provence|FR|FR-PAC|Aix Les Milles airport|43.506|5.366|9|small|0
LFMC||Le Cannet-des-Maures, Var|FR|FR-PAC|Le Luc-Le Cannet Airfield|43.385|6.387|6|medium|0
LFMD|CEQ|Cannes|FR|FR-PAC|Cannes Mandelieu Airport|43.548|6.955|6|medium|0
LFME||Nîmes|FR|FR-OCC|Nîmes Courbessac Airfield|43.854|4.414|9|small|0
LFMH|EBU|Andrézieux-Bouthéon, Loire|FR|FR-ARA|Saint-Étienne-Bouthéon Airport|45.541|4.296|5|medium|0
LFMI||Istres, Bouches-du-Rhône|FR|FR-PAC|Istres-Le Tubé Air Base|43.523|4.924|6|medium|0
LFMK|CCF|Carcassonne|FR|FR-OCC|Carcassonne Salvaza Airport|43.216|2.306|4|medium|1
LFML|MRS|Marignane, Bouches-du-Rhône|FR|FR-PAC|Marseille Provence Airport|43.438|5.213|2|large|1
LFMN|NCE|Nice, Alpes-Maritimes|FR|FR-PAC|Nice-Côte d'Azur Airport|43.658|7.216|3|large|1
LFMO||Orange, Vaucluse|FR|FR-PAC|Orange-Caritat (BA 115) Air Base|44.140|4.867|6|medium|0
LFMP|PGF|Perpignan/Rivesaltes|FR|FR-OCC|Perpignan-Rivesaltes (Llabanère) Airport|42.740|2.871|3|medium|1
LFMT|MPL|Montpellier/Méditerranée|FR|FR-OCC|Montpellier-Méditerranée Airport|43.576|3.963|3|large|1
LFMU|BZR|Béziers|FR|FR-OCC|Béziers Vias airport|43.324|3.354|4|medium|1
LFMV|AVN|Avignon|FR|FR-PAC|Avignon Caumont airport|43.907|4.902|4|medium|1
LFMX||Château-Arnoux-Saint-Auban, Alpes-de-Haute-Provence|FR|FR-PAC|Château-Arnoux-Saint-Auban Airfield|44.060|5.991|9|small|0
LFMY||Salon|FR|FR-PAC|Salon-de-Provence (BA 701) Air Base|43.606|5.109|6|medium|0
LFNB|MEN|Mende/Brénoux|FR|FR-OCC|Mende-Brenoux Airfield|44.502|3.533|9|medium|0
LFOA||Avord|FR|FR-CVL|Avord (BA 702) Air Base|47.053|2.632|3|medium|0
LFOB|BVA|Beauvais|FR|FR-HDF|Beauvais-Tillé airport|49.454|2.113|4|large|1
LFOC||Châteaudun, Eure-et-Loir|FR|FR-CVL|Châteaudun Airfield|48.058|1.379|4|medium|0
LFOE|EVX|Fauville, Eure|FR|FR-NOR|Évreux-Fauville (BA 105) Air Base|49.029|1.220|5|medium|0
LFOF||Alençon, Orne|FR|FR-NOR|Alençon-Valframbert Airfield|48.447|0.108|9|small|0
LFOH|LEH|Le Havre|FR|FR-NOR|Le Havre-Octeville Airport|49.534|0.088|4|medium|0
LFOI||Buigny-Saint-Maclou|FR|FR-HDF|Abbeville-Buigny Baie de Somme Airfield|50.144|1.832|9|medium|0
LFOJ||Boulay-les-Barres, Loiret|FR|FR-CVL|Orléans-Bricy (BA 123) Air Base|47.988|1.761|6|medium|0
LFOK|XCR|Chalons en Champagne|FR|FR-GES|Chalons Vatry airport|48.773|4.206|3|medium|1
LFOP|URO|Boos|FR|FR-NOR|Rouen Vallée de Seine Airport|49.385|1.179|3|medium|0
LFOR||Chartres, Eure-et-Loir|FR|FR-CVL|Chartres-Métropole Airfield|48.458|1.520|5|small|0
LFOS||Saint-Sylvain|FR|FR-NOR|Saint-Valery-Vittefleur Airfield|49.835|0.655|9|small|0
LFOT|TUF|Tours, Indre-et-Loire|FR|FR-CVL|Tours Val de Loire Airport|47.432|0.728|4|medium|1
LFOV|LVA|Laval, Mayenne|FR|FR-PDL|Laval-Entrammes Airport|48.032|-0.744|4|medium|0
LFOW||Fontaine-lès-Clercs, Aisne|FR|FR-HDF|Saint-Quentin-Roupy Airfield|49.816|3.206|9|small|0
LFOZ|ORE|Saint-Denis-de-l'Hôtel, Loiret|FR|FR-CVL|Orléans–Saint-Denis-de-l'Hôtel Airport|47.898|2.164|4|small|0
LFPB|LBG|Paris|FR|FR-IDF|Paris-Le Bourget International Airport|48.962|2.437|6|large|0
LFPC|CSF|Creil|FR|FR-HDF|Creil Air Base|49.254|2.519|6|medium|0
LFPG|CDG|Paris (Roissy-en-France, Val-d'Oise)|FR|FR-IDF|Charles de Gaulle International Airport|49.009|2.554|5|large|1
LFPM||Moissy-Cramayel, Seine-et-Marne|FR|FR-IDF|Melun-Villaroche Airfield|48.605|2.671|6|medium|0
LFPN|TNF|Toussus-le-Noble, Yvelines|FR|FR-IDF|Toussus-le-Noble Airport|48.752|2.106|6|medium|0
LFPO|ORY|Paris (Orly, Val-de-Marne)|FR|FR-IDF|Paris-Orly Airport|48.729|2.359|1|large|1
LFPT|POX|Cormeilles-en-Vexin, Val-d'Oise|FR|FR-IDF|Pontoise-Cormeilles Aerodrome|49.096|2.036|6|medium|0
LFPV|VIY|Vélizy-Villacoublay, Yvelines|FR|FR-IDF|Vélizy-Villacoublay Air Base|48.774|2.203|6|medium|0
LFQA||Prunay, Marne|FR|FR-GES|Reims-Prunay Airfield|49.209|4.157|5|small|0
LFQB||Barberey-Saint-Sulpice, Aube|FR|FR-GES|Troyes-Barberey Airport|48.322|4.017|4|medium|0
LFQG|NVS|Marzy, Nièvre|FR|FR-BFC|Nevers-Fourchambault Airport|47.003|3.113|4|medium|0
LFQH||Châtillon-sur-Seine|FR|FR-BFC|Châtillon-sur-Seine Airfield|47.844|4.580|9|small|0
LFQQ|LIL|Lesquin|FR|FR-HDF|Lille Airport|50.567|3.102|4|large|1
LFQV||Charleville-Mézières|FR|FR-GES|Charleville-Mézières Ardennes-Etienne Riché Airfield|49.784|4.647|9|medium|0
LFRB|BES|Brest|FR|FR-BRE|Brest Bretagne airport|48.448|-4.419|1|large|1
LFRC|CER|Cherbourg|FR|FR-NOR|Cherbourg Manche airport|49.650|-1.470|4|medium|0
LFRD|DNR|Dinard|FR|FR-BRE|Dinard Pleurtuit Saint-Malo airport|48.588|-2.080|5|medium|0
LFRG|DOL|Deauville|FR|FR-NOR|Deauville Normandie airport|49.365|0.154|5|medium|1
LFRH|LRT|Lorient/Lann/Bihoué|FR|FR-BRE|Lorient South Brittany (Bretagne Sud) Airport|47.761|-3.440|3|medium|0
LFRI|EDM|La Roche-sur-Yon|FR|FR-PDL|La Roche-sur-Yon Les Ajoncs Airport|46.702|-1.379|5|medium|0
LFRJ|LDV|Landivisiau|FR|FR-BRE|Landivisiau Air Base|48.530|-4.152|6|medium|0
LFRK|CFR|Caen|FR|FR-NOR|Caen Carpiquet airport|49.177|-0.455|3|medium|1
LFRL||Lanvéoc/Poulmic|FR|FR-BRE|Lanvéoc-Poulmic Air Base|48.282|-4.445|6|medium|0
LFRM|LME|Le Mans, Sarthe|FR|FR-PDL|Le Mans-Arnage Airport|47.949|0.202|3|medium|0
LFRN|RNS|Saint-Jacques-de-la-Lande, Ille-et-Vilaine|FR|FR-BRE|Rennes-Saint-Jacques Airport|48.069|-1.735|2|medium|1
LFRO|LAI|Lannion|FR|FR-BRE|Lannion Airport|48.754|-3.472|5|medium|0
LFRQ|UIP|Quimper/Pluguffan|FR|FR-BRE|Quimper-Cornouaille Airport|47.973|-4.170|5|medium|0
LFRS|NTE|Nantes|FR|FR-PDL|Nantes Atlantique Airport|47.153|-1.611|3|large|1
LFRT|SBK|Trémuson, Côtes-d'Armor|FR|FR-BRE|Saint-Brieuc-Armor Airport|48.539|-2.854|4|medium|0
LFRU|MXN|Morlaix/Ploujean|FR|FR-BRE|Morlaix-Ploujean Airport|48.603|-3.816|5|medium|0
LFRV|VNE|Vannes/Meucon|FR|FR-BRE|Vannes-Meucon Airport|47.723|-2.719|4|medium|0
LFRZ|SNR|Saint-Nazaire/Montoir|FR|FR-PDL|Saint-Nazaire-Montoir Airport|47.311|-2.153|5|medium|0
LFSA||Thise|FR|FR-BFC|Besançon-Thise Airfield|47.273|6.083|9|small|0
LFSB|BSL|Bâle / Mulhouse|FR|FR-GES|EuroAirport Basel–Mulhouse–Freiburg|47.601|7.521|3|large|1
LFSD|DIJ|Dijon|FR|FR-BFC|Dijon Longvic airport|47.269|5.090|3|medium|0
LFSG|EPL|Épinal|FR|FR-GES|Épinal Mirecourt Airport|48.325|6.070|5|medium|0
LFSI||Saint-Dizier|FR|FR-GES|Saint-Dizier – Robinson Air Base|48.636|4.899|5|medium|0
LFSL|BVE|Brive|FR|FR-NAQ|Brive Souillac airport|45.040|1.486|3|medium|1
LFSM||Courcelles-lès-Montbéliard|FR|FR-BFC|Montbéliard-Courcelles Airfield|47.487|6.791|5|medium|0
LFSN|ENC|Tomblaine, Meurthe-et-Moselle|FR|FR-GES|Nancy-Essey Airport|48.692|6.230|2|medium|0
LFSO||Thuilley-aux-Groseilles|FR|FR-GES|Nancy-Ochey (BA 133) Air Base|48.583|5.955|6|medium|0
LFST|SXB|Strasbourg|FR|FR-GES|Strasbourg Airport|48.538|7.628|3|large|1
LFSX||Saint-Sauveur|FR|FR-BFC|Luxeuil-Saint-Sauveur (BA 116) Air Base|47.788|6.353|4|medium|0
LFTH|TLN|Hyères, Var|FR|FR-PAC|Toulon-Hyères Airport|43.097|6.146|4|medium|1
LFTW|FNI|Nîmes/Garons|FR|FR-OCC|Nîmes-Arles-Camargue Airport|43.757|4.416|5|medium|1
LFVP|FSP|Saint-Pierre|PM|PM-SP|Saint-Pierre Pointe-Blanche Airport|46.763|-56.175|3|medium|1
LFXA||Ambérieu|FR|FR-ARA|Ambérieu Air Base (BA 278)|45.987|5.328|5|medium|0
LFYR||Gièvres, Loir-et-Cher|FR|FR-CVL|Romorantin Pruniers Airbase|47.318|1.691|4|small|0
LGAD|PYR|Andravida|GR|GR-G|Andravida Air Base|37.921|21.293|3|medium|0
LGAL|AXD|Alexandroupolis|GR|GR-A|Alexandroupoli Democritus Airport|40.856|25.956|3|medium|1
LGAV|ATH|Spata-Artemida|GR|GR-I|Athens Eleftherios Venizelos International Airport|37.936|23.945|1|large|1
LGBL|VOL|Nea Anchialos|GR|GR-E|Nea Anchialos National Airport|39.220|22.794|3|medium|1
LGEL||Elefsina|GR|GR-I|Elefsis Air Base|38.064|23.556|6|medium|0
LGHI|JKH|Chios Island|GR|GR-K|Chios Island National Airport|38.343|26.141|4|medium|1
LGIO|IOA|Ioannina|GR|GR-D|Ioannina King Pyrrhus National Airport|39.696|20.823|4|medium|1
LGIR|HER|Heraklion|GR|GR-M|Heraklion International Nikos Kazantzakis Airport|35.340|25.180|2|large|1
LGKC|KIT|Kithira Island|GR|GR-I|Kithira Airport|36.274|23.017|3|small|1
LGKF|EFL|Kefallinia Island|GR|GR-F|Kefalonia International Airport "Anna Pollatou"|38.120|20.500|4|large|1
LGKL|KLX|Kalamata|GR|GR-J|Kalamata Airport|37.068|22.025|4|medium|1
LGKO|KGS|Kos Island|GR|GR-L|Kos International Airport "Ippokratis"|36.795|27.091|4|large|1
LGKP|AOK|Karpathos Island|GR|GR-L|Karpathos Airport|35.421|27.146|3|medium|1
LGKR|CFU|Kerkyra (Corfu)|GR|GR-F|Corfu Ioannis Kapodistrias International Airport|39.601|19.912|1|large|1
LGKV|KVA|Kavala|GR|GR-A|Kavala Alexander the Great International Airport|40.913|24.619|4|large|1
LGKZ|KZI|Kozani|GR|GR-C|Kozani National Airport Filippos|40.286|21.841|3|medium|1
LGLM|LXS|Limnos Island|GR|GR-K|Limnos Airport|39.917|25.236|4|small|1
LGMK|JMK|Mykonos|GR|GR-L|Mykonos Island National Airport|37.435|25.348|3|medium|1
LGMT|MJT|Mytilene|GR|GR-K|Mytilene International Airport|39.057|26.599|4|medium|1
LGNX|JNX|Naxos|GR|GR-L|Naxos Island National Airport|37.081|25.368|6|small|1
LGPA|PAS|Paros|GR|GR-L|Paros National Airport|37.020|25.113|5|small|1
LGPZ|PVK|Preveza|GR|GR-D|Aktion National Airport|38.925|20.765|4|medium|1
LGRP|RHO|Rhodes|GR|GR-L|Rhodes International Airport "Diagoras"|36.405|28.086|1|large|1
LGRX|GPA|Patras|GR|GR-G|Patras Araxos Agamemnon Airport|38.151|21.426|5|medium|1
LGSA|CHQ|Souda|GR|GR-M|Chania International Airport|35.531|24.151|3|large|1
LGSK|JSI|Skiathos|GR|GR-E|Skiathos Island National Airport|39.177|23.504|4|medium|1
LGSM|SMI|Samos Island|GR|GR-K|Samos Airport|37.690|26.912|4|medium|1
LGSO|JSY|Syros Island|GR|GR-L|Syros Airport|37.423|24.951|6|small|1
LGSR|JTR|Santorini Island|GR|GR-L|Santorini International Airport|36.400|25.479|4|large|1
LGSY|SKU|Skiros Island|GR|GR-H|Skiros Airport|38.968|24.487|3|small|1
LGTS|SKG|Thessaloniki|GR|GR-B|Thessaloniki Macedonia International Airport|40.519|22.970|1|large|1
LGZA|ZTH|Zakynthos|GR|GR-F|Zakynthos International Airport "Dionysios Solomos"|37.751|20.884|5|large|1
LHBC||Békéscsaba|HU|HU-BE|Békéscsaba Airfield|46.677|21.161|4|small|0
LHBP|BUD|Budapest|HU|HU-BU|Budapest Liszt Ferenc International Airport|47.430|19.262|2|large|1
LHDC|DEB|Debrecen|HU|HU-HB|Debrecen International Airport|47.489|21.616|4|large|1
LHKE||Kecskemét|HU|HU-BK|Kecskemét Air Base|46.917|19.749|4|medium|0
LHNY||Nyíregyháza|HU|HU-SZ|Nyíregyháza Airfield|47.984|21.692|3|small|0
LHPA||Pápa|HU|HU-VE|Pápa Air Base|47.364|17.501|3|small|0
LHPP|PEV|Pécs|HU|HU-BA|Pécs-Pogány International Airport|45.989|18.242|2|large|1
LHPR||Győr|HU|HU-GS|Győr-Pér Airport|47.628|17.805|5|medium|1
LHSM|SOB|Sármellék|HU|HU-ZA|Hévíz–Balaton Airport|46.686|17.159|4|medium|1
LHSN||Szolnok|HU|HU-JN|Szolnok Air Base|47.123|20.235|6|medium|0
LHUD||Szeged|HU|HU-CS|Szeged Airport|46.245|20.092|3|small|0
LIBA||San Giovanni Rotondo (FG)|IT|IT-75|Amendola Air Base|41.538|15.717|6|medium|0
LIBC|CRV|Isola di Capo Rizzuto (KR)|IT|IT-78|Crotone Sant'Anna Pythagoras Airport|38.997|17.080|4|medium|1
LIBD|BRI|Bari|IT|IT-75|Bari Karol Wojtyła International Airport|41.139|16.761|4|large|1
LIBF|FOG|Foggia (FG)|IT|IT-75|Foggia Gino Lisa Airport|41.434|15.535|4|medium|1
LIBG|TAR|Grottaglie|IT|IT-75|Taranto-Grottaglie Marcello Arlotta Airport|40.518|17.403|5|medium|0
LIBH||Marina di Ginosa|IT|IT-75|Marina di Ginosa Heliport|40.424|16.888|9|heliport|0
LIBN|LCC|Galatina (LE)|IT|IT-75|Lecce Galatina Air Base / Galatina Fortunato Cesari Airport|40.239|18.133|5|medium|0
LIBP|PSR|Pescara|IT|IT-65|Abruzzo Airport|42.431|14.183|4|large|1
LIBR|BDS|Brindisi|IT|IT-75|Brindisi Airport|40.658|17.947|2|large|1
LIBV||Gioia del Colle (BA)|IT|IT-75|Gioia del Colle Antonio Ramirez Air Base|40.768|16.933|5|medium|0
LICA|SUF|Lamezia Terme (CZ)|IT|IT-78|Lamezia Terme Sant'Eufemia International Airport|38.906|16.246|1|large|1
LICB|CIY|Comiso|IT|IT-82|Comiso Airport|36.996|14.609|4|medium|1
LICC|CTA|Catania|IT|IT-82|Catania-Fontanarossa Airport|37.467|15.066|3|large|1
LICD|LMP|Lampedusa|IT|IT-82|Lampedusa Airport|35.498|12.618|3|medium|1
LICG|PNL|Pantelleria (TP)|IT|IT-82|Pantelleria Airport|36.817|11.969|3|medium|1
LICJ|PMO|Palermo|IT|IT-82|Falcone–Borsellino Airport|38.176|13.091|2|large|1
LICP||Palermo|IT|IT-82|Palermo-Boccadifalco Airport|38.116|13.313|9|medium|0
LICR|REG|Reggio Calabria|IT|IT-78|Reggio Calabria Airport|38.071|15.652|4|medium|1
LICT|TPS|Trapani (TP)|IT|IT-82|Vincenzo Florio Airport Trapani-Birgi|37.911|12.488|4|medium|1
LICU||Ustica (PA)|IT|IT-82|Ustica Heliport|38.707|13.177|9|heliport|0
LICZ|NSY|Sigonella (CT)|IT|IT-82|Sigonella Navy Air Base|37.402|14.922|6|medium|0
LIEA|AHO|Alghero|IT|IT-88|Alghero-Fertilia Airport|40.632|8.291|3|medium|1
LIED|DCI|Decimomannu|IT|IT-88|Decimomannu Air Base|39.354|8.972|6|medium|0
LIEE|CAG|Cagliari|IT|IT-88|Cagliari Elmas Airport|39.251|9.054|2|large|1
LIEO|OLB|Olbia (SS)|IT|IT-88|Olbia Costa Smeralda Airport|40.899|9.518|3|large|1
LIEP||Perdasdefogu (OG)|IT|IT-88|Aliquirra Airfield|39.678|9.462|9|small|0
LIMA||Torino (TO)|IT|IT-21|Torino-Aeritalia Airport|45.084|7.603|6|medium|0
LIMC|MXP|Ferno (VA)|IT|IT-25|Milan Malpensa International Airport|45.631|8.728|2|large|1
LIME|BGY|Orio al Serio (BG)|IT|IT-25|Il Caravaggio International Airport|45.669|9.709|5|large|1
LIMF|TRN|Caselle Torinese (TO)|IT|IT-21|Turin Airport|45.201|7.650|3|large|1
LIMG|ALL|Villanova d'Albenga (SV)|IT|IT-42|Riviera Villanova d'Albenga International Airport|44.051|8.127|6|medium|0
LIMH||Valtournenche|IT|IT-23|Pian Rosà Heliport|45.933|7.709|5|heliport|0
LIMJ|GOA|Genova (GE)|IT|IT-42|Genoa Cristoforo Colombo Airport|44.412|8.841|3|large|1
LIML|LIN|Segrate (MI)|IT|IT-25|Milano Linate Airport|45.445|9.277|4|large|1
LIMN||Cameri (NO)|IT|IT-21|Cameri Air Base|45.530|8.669|6|medium|0
LIMP|PMF|Parma (PR)|IT|IT-45|Parma Airport|44.826|10.297|3|medium|1
LIMS||San Damiano (PC)|IT|IT-45|Piacenza San Damiano Air Base|44.914|9.722|4|medium|0
LIMW|AOT|Saint-Christophe (AO)|IT|IT-23|Aosta Corrado Gex Airport|45.739|7.368|6|medium|0
LIMZ|CUF|Levaldigi (CN)|IT|IT-21|Cuneo International Airport|44.547|7.623|4|medium|1
LIPA|AVB|Aviano (PN)|IT|IT-36|Aviano Air Base|46.032|12.597|6|medium|0
LIPB|BZO|Bolzano (BZ)|IT|IT-32|Bolzano Airport|46.459|11.326|4|medium|1
LIPC||Cervia (RA)|IT|IT-45|Cervia Air Base|44.224|12.307|6|medium|0
LIPD|UDN|Campoformido (UD)|IT|IT-36|Udine-Campoformido Airfield|46.031|13.182|9|small|0
LIPE|BLQ|Bologna|IT|IT-45|Bologna Guglielmo Marconi Airport|44.535|11.289|5|large|1
LIPF||Ferrara (FE)|IT|IT-45|Ferrara-San Luca Airfield|44.812|11.614|5|small|0
LIPH|TSF|Treviso (TV)|IT|IT-34|Treviso Airport|45.648|12.194|6|large|1
LIPI||Codroipo (UD)|IT|IT-36|Udine-Rivolto Air Base|45.979|13.049|6|medium|0
LIPK|FRL|Forlì (FC)|IT|IT-45|Forlì-Luigi Ridolfi International Airport|44.195|12.070|4|medium|1
LIPL||Ghedi (BS)|IT|IT-25|Ghedi Air Base|45.433|10.269|6|medium|0
LIPO|VBS|Montichiari (BS)|IT|IT-25|Brescia Gabriele d'Annunzio Airport|45.429|10.331|4|medium|1
LIPQ|TRS|Ronchi dei Legionari/Trieste|IT|IT-36|Trieste Airport|45.828|13.467|4|large|1
LIPR|RMI|Rimini (RN)|IT|IT-45|Federico Fellini International Airport|44.020|12.612|5|large|1
LIPS||Istrana (TV)|IT|IT-34|Istrana Air Base|45.684|12.087|6|medium|0
LIPU||Padova (PD)|IT|IT-34|Padova Gino Allegri Airfield|45.395|11.847|5|medium|0
LIPX|VRN|Caselle (VR)|IT|IT-34|Verona Villafranca Valerio Catullo Airport|45.395|10.887|3|large|1
LIPY|AOI|Falconara Marittima (AN)|IT|IT-57|Marche Airport|43.616|13.362|3|medium|1
LIPZ|VCE|Venezia (VE)|IT|IT-34|Venice Marco Polo Airport|45.505|12.352|1|large|1
LIQB||Arezzo (AR)|IT|IT-52|Arezzo Molin Blanco Airfield|43.455|11.847|9|small|0
LIQC||Anacapri (NA)|IT|IT-72|Anacapri Heliport|40.559|14.201|5|heliport|0
LIQN||Rieti (RI)|IT|IT-62|Rieti Airfield|42.427|12.852|5|small|0
LIQW||Sarzana (SP)|IT|IT-42|Sarzana-Luni Bartolomeo Arrigoni Airport|44.087|9.988|5|medium|0
LIRA|CIA|Rome|IT|IT-62|Ciampino–G. B. Pastine International Airport|41.799|12.595|6|large|1
LIRE||Pomezia (RM)|IT|IT-62|Pratica di Mare Air Base|41.654|12.445|6|medium|0
LIRF|FCO|Rome|IT|IT-62|Rome–Fiumicino Leonardo da Vinci International Airport|41.805|12.252|0|large|1
LIRG||Guidonia (RM)|IT|IT-62|Guidonia Air Base|41.990|12.741|5|medium|0
LIRH||Frosinone|IT|IT-62|Frosinone Air Base|41.649|13.295|4|small|0
LIRI|QSR|Salerno|IT|IT-72|Salerno Costa d'Amalfi Airport|40.620|14.911|5|medium|1
LIRJ|EBA|Campo nell'Elba (LI)|IT|IT-52|Marina di Campo Airport|42.761|10.240|9|medium|1
LIRL||Latina|IT|IT-62|Latina Air Base|41.542|12.909|5|medium|0
LIRM||Caserta|IT|IT-72|Grazzanise Air Base|41.061|14.082|6|medium|0
LIRN|NAP|Napoli|IT|IT-72|Naples International Airport|40.886|14.291|2|large|1
LIRP|PSA|Pisa (PI)|IT|IT-52|Pisa International Airport|43.684|10.393|4|large|1
LIRQ|FLR|Firenze (FI)|IT|IT-52|Florence Airport, Peretola|43.809|11.203|3|large|1
LIRS|GRS|Grosseto (GR)|IT|IT-52|Grosseto Corrado Baccarini Air Base / Grosseto Airport|42.760|11.072|3|medium|0
LIRU||Rome|IT|IT-62|Rome Urbe Airport|41.952|12.502|6|medium|0
LIRV||Viterbo|IT|IT-62|Viterbo Airport|42.435|12.061|5|medium|0
LIRZ|PEG|Perugia (PG)|IT|IT-55|Perugia San Francesco d'Assisi – Umbria International Airport|43.096|12.513|5|large|1
LIVD||Toblach (Dobbiaco) (BZ)|IT|IT-32|Dobbiaco-Toblach Airstrip|46.727|12.231|5|small|0
LJCE||Cerklje ob Krki|SI|SI-009|Cerklje ob Krki Air Base|45.900|15.530|6|medium|0
LJLJ|LJU|Zgornji Brnik|SI|SI-012|Ljubljana Jože Pučnik Airport|46.224|14.458|4|large|1
LJMB|MBX|Maribor|SI|SI-160|Maribor Edvard Rusjan Airport|46.480|15.686|5|medium|1
LJMS||Murska Sobota|SI|SI-080|Murska Sobota Airfield|46.629|16.175|9|small|0
LJPZ|POW|Sečovlje|SI|SI-090|Portorož Airport|45.472|13.616|5|medium|0
LKCV||Chotusice|CZ|CZ-ST|Čáslav Air Base|49.940|15.382|6|medium|0
LKKB||Prague|CZ|CZ-PR|Prague–Kbely Air Base|50.121|14.544|6|medium|0
LKKU|UHE|Uherské Hradiště|CZ|CZ-ZL|Kunovice Airport|49.029|17.440|5|medium|0
LKKV|KLV|Karlovy Vary|CZ|CZ-KA|Karlovy Vary Airport|50.203|12.915|4|medium|1
LKLB||Liberec|CZ|CZ-LI|Liberec Airfield|50.767|15.023|4|small|0
LKLN||Plzen|CZ|CZ-PL|Plzeň-Líně Airport|49.675|13.275|5|medium|0
LKMT|OSR|Mošnov|CZ|CZ-MO|Leoš Janáček Airport Ostrava|49.696|18.111|3|large|1
LKNA||Sedlec|CZ|CZ-VY|Náměšť Air Base|49.166|16.124|5|medium|0
LKPD|PED|Pardubice|CZ|CZ-PA|Pardubice Airport|50.015|15.740|3|large|1
LKPO|PRV|Přerov|CZ|CZ-OL|Přerov Air Base|49.426|17.405|4|medium|0
LKPR|PRG|Prague|CZ|CZ-PR|Václav Havel Airport Prague|50.101|14.260|2|large|1
LKTB|BRQ|Brno|CZ|CZ-JM|Brno-Tuřany Airport|49.151|16.694|3|medium|1
LKVO|VOD|Vodochody|CZ|CZ-ST|Vodochody Airport|50.217|14.396|6|medium|0
LLBG|TLV|Tel Aviv|IL|IL-M|Ben Gurion International Airport|32.011|34.887|1|large|1
LLBS|BEV|Beersheba|IL|IL-D|Beersheba (Teyman) Airport|31.287|34.723|9|small|0
LLER|ETM|Eilat|IL|IL-D|Ramon International Airport|29.727|35.014|5|large|1
LLHA|HFA|Haifa|IL|IL-HA|Uri Michaeli Haifa International Airport|32.810|35.044|4|medium|1
LLIB|RPN|Rosh Pina|IL|IL-Z|Rosh Pina Airport|32.981|35.572|5|medium|0
LLOV|VDA|Eilat|IL|IL-D|Ovda Airport|29.940|34.936|5|small|0
LMML|MLA|Valletta|MT|MT-25|Malta International Airport|35.846|14.492|1|large|1
LOAN||Wiener Neustadt|AT|AT-3|Wiener Neustadt East Airport|47.843|16.260|6|medium|0
LOAV||Bad Vöslau|AT|AT-3|Vöslau-Kottingbrunn Airfield|47.964|16.259|5|small|0
LOIH|HOH|Hohenems|AT|AT-8|Hohenems-Dornbirn Airfield|47.384|9.700|5|small|0
LOWG|GRZ|Feldkirchen bei Graz|AT|AT-6|Graz Airport|46.991|15.440|3|large|1
LOWI|INN|Innsbruck|AT|AT-7|Innsbruck Airport|47.260|11.344|3|large|1
LOWK|KLU|Klagenfurt am Wörthersee|AT|AT-2|Klagenfurt Airport|46.643|14.338|3|large|1
LOWL|LNZ|Linz|AT|AT-4|Linz-Hörsching Airport|48.235|14.188|3|large|1
LOWS|SZG|Salzburg|AT|AT-5|Salzburg Airport|47.793|13.004|3|large|1
LOWW|VIE|Vienna|AT|AT-9|Vienna International Airport|48.110|16.570|0|large|1
LOWZ||Zell am See|AT|AT-5|Zell am See Airfield|47.291|12.791|4|small|0
LOXA||Aigen im Ennstal|AT|AT-6|Fiala-Fernbrugg Air Base|47.536|14.141|9|small|0
LOXT||Tulln an der Donau|AT|AT-3|Brumowski  Air Base|48.320|16.113|9|small|0
LOXZ||Zeltweg|AT|AT-6|Hinterstoisser Air Base|47.203|14.744|4|medium|0
LPAR||Vila Franca de Xira|PT|PT-11|Alverca Air Base|38.883|-9.030|6|medium|0
LPAZ|SMA|Vila do Porto|PT|PT-20|Santa Maria Airport|36.971|-25.171|0|medium|1
LPBG|BGC|Bragança|PT|PT-04|Bragança Airport|41.858|-6.707|9|medium|1
LPBJ|BYJ|Beja|PT|PT-02|Beja Airport / Airbase|38.079|-7.932|3|medium|0
LPCR|CVU|Corvo|PT|PT-20|Corvo Airport|39.672|-31.114|6|small|1
LPCS|CAT|Cascais|PT|PT-11|Cascais Airport|38.725|-9.355|6|medium|1
LPFL|FLW|Santa Cruz das Flores|PT|PT-20|Flores Airport|39.455|-31.131|1|medium|1
LPFR|FAO|Faro|PT|PT-08|Faro - Gago Coutinho International Airport|37.016|-7.971|3|large|1
LPGR|GRW|Santa Cruz da Graciosa|PT|PT-20|Graciosa Airport|39.092|-28.030|6|medium|1
LPHR|HOR|Horta|PT|PT-20|Horta Airport|38.520|-28.716|3|medium|1
LPLA|TER|Praia da Vitória|PT|PT-20|Lajes Airport|38.762|-27.091|2|medium|1
LPMA|FNC|Funchal|PT|PT-30|Cristiano Ronaldo International Airport|32.698|-16.775|5|large|1
LPMR|QLR||PT|PT-10|Monte Real Air Base|39.828|-8.887|3|medium|0
LPMT||Montijo|PT|PT-15|Montijo Air Base|38.709|-9.034|6|medium|0
LPOV||Ovar|PT|PT-01|Ovar Air Base|40.916|-8.646|5|medium|0
LPPD|PDL|Ponta Delgada|PT|PT-20|João Paulo II Airport|37.741|-25.698|3|large|1
LPPI|PIX|Pico Island|PT|PT-20|Pico Airport|38.554|-28.441|6|medium|1
LPPR|OPO|Porto|PT|PT-13|Francisco de Sá Carneiro Airport|41.248|-8.681|2|large|1
LPPS|PXO|Vila Baleira|PT|PT-30|Porto Santo Airport|33.073|-16.350|1|medium|1
LPPT|LIS|Lisbon|PT|PT-11|Lisbon Humberto Delgado Airport|38.781|-9.136|1|large|1
LPSJ|SJZ|Velas|PT|PT-20|São Jorge Airport|38.666|-28.176|6|medium|1
LPST||Sintra|PT|PT-11|Sintra Air Base|38.831|-9.340|6|medium|0
LPVR|VRL|Vila Real|PT|PT-17|Vila Real Airport|41.274|-7.720|9|medium|1
LQBK|BNX|Mahovljani|BA|BA-SRP|Banja Luka International Airport|44.941|17.298|3|large|1
LQMO|OMO|Mostar|BA|BA-BIH|Mostar International Airport|43.282|17.846|4|large|1
LQSA|SJJ|Sarajevo|BA|BA-BIH|Sarajevo International Airport|43.825|18.331|2|large|1
LQTZ|TZL|Dubrave Gornje|BA|BA-BIH|Tuzla International Airport|44.460|18.724|4|large|1
LRAR|ARW|Arad|RO|RO-AR|Arad International Airport|46.176|21.264|6|medium|1
LRBC|BCM|Bacău|RO|RO-BC|Bacău George Enescu International  Airport|46.522|26.910|3|large|1
LRBM|BAY|Tăuții-Măgherăuș|RO|RO-MM|Maramureș International Airport|47.658|23.464|6|medium|1
LRBS|BBU|Bucharest|RO|RO-B|Bucharest Băneasa Aurel Vlaicu International Airport|44.503|26.103|6|large|1
LRBV|GHV|Brașov (Ghimbav)|RO|RO-BV|Brașov-Ghimbav International Airport|45.706|25.523|3|large|1
LRCK|CND|Constanța|RO|RO-CT|Mihail Kogălniceanu International Airport|44.362|28.488|3|large|1
LRCL|CLJ|Cluj-Napoca|RO|RO-CJ|Avram Iancu Cluj International Airport|46.786|23.686|2|large|1
LRCS|CSB|Caransebeş|RO|RO-CS|Caransebeş Airport|45.420|22.253|9|medium|0
LRCT||Câmpia Turzii|RO|RO-CJ|Câmpia Turzii Air Base|46.502|23.886|5|medium|0
LRCV|CRA|Craiova|RO|RO-DJ|Craiova International Airport|44.318|23.889|2|large|1
LRIA|IAS|Iaşi|RO|RO-IS|Iaşi International Airport|47.180|27.621|4|large|1
LROD|OMR|Oradea|RO|RO-BH|Oradea International Airport|47.025|21.902|3|large|1
LROP|OTP|Otopeni|RO|RO-IF|Bucharest Henri Coandă International Airport|44.572|26.103|1|large|1
LRSB|SBZ|Sibiu|RO|RO-SB|Sibiu International Airport|45.786|24.087|3|large|1
LRSM|SUJ|Satu Mare|RO|RO-SM|Satu Mare International Airport|47.703|22.886|2|medium|1
LRSV|SCV|Suceava|RO|RO-SV|Suceava Ștefan cel Mare International Airport|47.688|26.354|2|large|1
LRTC|TCE|Mihail Kogălniceanu|RO|RO-TL|Tulcea Danube Delta Airport|45.063|28.714|5|medium|0
LRTM|TGM|Recea|RO|RO-MS|Târgu Mureş Transilvania International Airport|46.468|24.413|4|medium|1
LRTR|TSR|Timişoara|RO|RO-TM|Timișoara Traian Vuia International Airport|45.810|21.338|3|large|1
LSGC||La Chaux-de-Fonds|CH|CH-NE|Les Eplatures Airport|47.084|6.793|4|medium|0
LSGG|GVA|Geneva|CH|CH-GE|Geneva International Airport|46.238|6.109|1|large|1
LSGL||Lausanne|CH|CH-VD|Lausanne la Blécherette Airport|46.545|6.617|9|small|0
LSGN||Boudry|CH|CH-NE|Neuchâtel Airfield|46.957|6.865|9|small|0
LSGS|SIR|Sion|CH|CH-VS|Sion Airport|46.219|7.327|3|medium|0
LSMA||Alpnach|CH|CH-OW|Alpnach Air Base|46.944|8.284|6|medium|0
LSMD||Zurich|CH|CH-ZH|Dübendorf Air Base|47.399|8.648|6|medium|0
LSME|EML|Emmen|CH|CH-LU|Emmen Air Base|47.092|8.305|3|medium|0
LSMM||Meiringen|CH|CH-BE|Meiringen Air Base|46.742|8.109|5|small|0
LSMP|VIP|Payerne|CH|CH-FR|Payerne Air Base|46.843|6.915|5|medium|0
LSZA|LUG|Agno|CH|CH-TI|Lugano Airport|46.004|8.911|4|medium|1
LSZB|BRN|Bern|CH|CH-BE|Bern Airport|46.913|7.499|4|medium|1
LSZC|BXO|Buochs|CH|CH-NW|Buochs Airport|46.974|8.397|6|small|0
LSZG||Grenchen|CH|CH-SO|Grenchen Airfield|47.182|7.417|5|medium|0
LSZH|ZRH|Zurich|CH|CH-ZH|Zürich Airport|47.458|8.548|4|large|1
LSZL||Locarno|CH|CH-TI|Locarno Airport|46.163|8.879|6|small|0
LSZR|ACH|St. Gallen|CH|CH-SG|Sankt Gallen Altenrhein Airport|47.485|9.561|5|medium|1
LSZS|SMV|Samedan|CH|CH-GR|Engadin Airport|46.534|9.884|3|medium|0
LTAB||Ankara|TR|TR-06|Güvercinlik Airport|39.935|32.741|6|small|0
LTAC|ESB|Ankara|TR|TR-06|Esenboğa International Airport|40.128|32.995|1|large|1
LTAD|ANK|Ankara|TR|TR-06|Etimesgut Air Base|39.950|32.689|7|medium|0
LTAE||Ankara|TR|TR-06|Akıncı Air Base|40.079|32.566|6|medium|0
LTAF|ADA|Seyhan|TR|TR-01|Adana Şakirpaşa Airport|36.982|35.280|6|small|0
LTAG|UAB|Sarıçam|TR|TR-01|İncirlik Air Base|37.002|35.426|6|medium|0
LTAH|AFY|Afyonkarahisar|TR|TR-03|Afyon Air Base|38.726|30.601|4|medium|0
LTAI|AYT|Antalya|TR|TR-07|Antalya International Airport|36.899|30.801|2|large|1
LTAJ|GZT|Gaziantep|TR|TR-27|Gaziantep Oğuzeli International Airport|36.947|37.479|3|large|1
LTAL|KFS|Kastamonu|TR|TR-37|Kastamonu Airport|41.314|33.796|1|medium|1
LTAN|KYA|Konya|TR|TR-42|Konya Airport|37.979|32.562|3|large|1
LTAP|MZH|Amasya|TR|TR-05|Amasya Merzifon Airport|40.829|35.522|3|medium|1
LTAR|VAS|Sivas|TR|TR-58|Sivas Nuri Demirağ Airport|39.814|36.904|3|medium|1
LTAS|ONQ|Zonguldak|TR|TR-67|Zonguldak Çaycuma Airport|41.506|32.089|3|medium|1
LTAT|MLX|Malatya|TR|TR-44|Malatya Erhaç Airport|38.435|38.091|2|medium|1
LTAU|ASR|Kayseri|TR|TR-38|Kayseri Erkilet International Airport|38.770|35.495|3|large|1
LTAV||Sivrihisar|TR|TR-26|Sivrihisar Airport|39.452|31.365|9|medium|0
LTAW|TJK|Tokat|TR|TR-60|Tokat Airport|40.325|36.391|4|medium|1
LTAY|DNZ|Denizli|TR|TR-20|Çardak Airport|37.786|29.701|3|medium|1
LTAZ|NAV|Nevşehir|TR|TR-50|Nevşehir Kapadokya Airport|38.772|34.535|4|large|1
LTBA|ISL|Istanbul(Bakırköy)|TR|TR-34|İstanbul Atatürk Airport|40.972|28.824|5|large|0
LTBD|CII|Aydın|TR|TR-09|Aydın Çıldır Airport|37.815|27.888|4|small|0
LTBE||Bursa|TR|TR-16|Bursa Yunuseli Airport|40.233|29.006|9|small|0
LTBF|BZI|Balıkesir|TR|TR-10|Balıkesir Airport|39.619|27.926|4|medium|1
LTBG|BDM|Bandırma|TR|TR-10|Bandırma Airport|40.318|27.978|4|medium|0
LTBH|CKZ|Çanakkale|TR|TR-17|Çanakkale Airport|40.138|26.427|4|medium|1
LTBI|ESK|Eskişehir|TR|TR-26|Eskişehir Air Base|39.784|30.582|7|medium|0
LTBJ|ADB|Gaziemir|TR|TR-35|Adnan Menderes International Airport|38.292|27.157|2|large|1
LTBL|IGL|Çiğli|TR|TR-35|Çiğli Airbase|38.513|27.010|6|medium|0
LTBM||Isparta|TR|TR-32|Isparta Airport|37.787|30.588|9|small|0
LTBO|USQ|Uşak|TR|TR-64|Uşak Airport|38.681|29.472|4|medium|0
LTBQ|KCO|Kartepe|TR|TR-41|Cengiz Topel Airport|40.735|30.083|4|medium|0
LTBR|YEI|Yenişehir|TR|TR-16|Bursa Yenişehir Airport|40.255|29.563|4|medium|1
LTBS|DLM|Dalaman|TR|TR-48|Dalaman International Airport|36.713|28.793|4|large|1
LTBT||Akhisar|TR|TR-45|Akhisar Airport / Akhisar Air Base|38.809|27.834|4|medium|0
LTBU|TEQ|Çorlu|TR|TR-59|Tekirdağ Çorlu Airport|41.138|27.919|4|medium|1
LTBY|AOE|Eskişehir|TR|TR-26|Hasan Polatkan Airport|39.812|30.519|3|large|1
LTBZ|KZR|Altıntaş|TR|TR-43|Zafer Airport|39.111|30.130|4|medium|1
LTCA|EZS|Elazığ|TR|TR-23|Elazığ Airport|38.598|39.283|4|medium|1
LTCB|OGU|Ordu|TR|TR-52|Ordu–Giresun Airport|40.967|38.086|7|medium|1
LTCC|DIY|Diyarbakır|TR|TR-21|Diyarbakır Airport|37.894|40.201|3|medium|1
LTCD|ERC|Erzincan|TR|TR-24|Erzincan Airport|39.710|39.527|3|medium|1
LTCE|ERZ|Erzurum|TR|TR-25|Erzurum International Airport|39.957|41.170|3|medium|1
LTCF|KSY|Kars|TR|TR-36|Kars Airport|40.562|43.115|3|medium|1
LTCG|TZX|Trabzon|TR|TR-61|Trabzon International Airport|40.995|39.790|1|medium|1
LTCI|VAN|Van|TR|TR-65|Van Ferit Melen Airport|38.468|43.332|1|medium|1
LTCJ|BAL|Batman|TR|TR-72|Batman Airport|37.929|41.117|4|medium|1
LTCK|MSR|Muş|TR|TR-49|Muş Airport|38.748|41.661|3|medium|1
LTCL|SXZ|Siirt|TR|TR-56|Siirt Airport|37.979|41.840|4|medium|0
LTCM|NOP|Sinop|TR|TR-57|Sinop Airport|42.018|35.072|3|medium|1
LTCN|KCM|Kahramanmaraş|TR|TR-46|Kahramanmaraş Airport|37.539|36.954|4|medium|1
LTCO|AJI|Ağrı|TR|TR-04|Ağrı Airport|39.656|43.026|3|medium|1
LTCP|ADF|Adıyaman|TR|TR-02|Adıyaman Airport|37.731|38.469|5|medium|1
LTCR|MQM|Mardin|TR|TR-47|Mardin Airport|37.223|40.632|5|medium|1
LTCS|GNY|Şanlıurfa|TR|TR-63|Şanlıurfa GAP Airport|37.446|38.896|3|large|1
LTCT|IGD|Iğdır|TR|TR-76|Iğdır Airport|39.977|43.877|5|medium|1
LTCU|BGG|Bingöl|TR|TR-12|Bingöl Airport|38.860|40.594|4|medium|1
LTCV|NKT|Şırnak|TR|TR-73|Şırnak Şerafettin Elçi Airport|37.365|42.058|4|medium|1
LTCW|YKO|Hakkari|TR|TR-30|Hakkari Yüksekova Airport|37.550|44.238|4|medium|1
LTDA|HTY|Antakya|TR|TR-31|Hatay Airport|36.361|36.286|4|medium|1
LTDB|COV|Tarsus|TR|TR-33|Çukurova International Airport|36.891|35.071|1|large|1
LTFA||Çiğli|TR|TR-35|Kaklıç Airport|38.518|26.977|6|small|0
LTFB|IZM|Selçuk|TR|TR-35|Selçuk Efes Airport|37.951|27.329|5|small|0
LTFC|ISE|Isparta|TR|TR-32|Süleyman Demirel International Airport|37.855|30.368|5|medium|1
LTFD|EDO|Edremit|TR|TR-10|Balıkesir Koca Seyit Airport|39.553|27.010|3|large|1
LTFE|BJV|Bodrum|TR|TR-48|Milas Bodrum International Airport|37.249|27.664|4|large|1
LTFG|GZP|Gazipaşa|TR|TR-07|Gazipaşa-Alanya Airport|36.299|32.297|3|medium|1
LTFH|SZF|Samsun|TR|TR-55|Samsun-Çarşamba Airport|41.254|36.568|2|medium|1
LTFJ|SAW|Pendik, Istanbul|TR|TR-34|Istanbul Sabiha Gökçen International Airport|40.899|29.309|5|large|1
LTFK|GKD|Gökçeada|TR|TR-17|Gökçeada Airport|40.204|25.883|5|small|0
LTFM|IST|Istanbul|TR|TR-34|İstanbul Airport|41.275|28.732|0|large|1
LTFO|RZV|Rize|TR|TR-53|Rize–Artvin Airport|41.180|40.849|4|medium|1
LUBL|BZY|Bălți|MD|MD-RS|Bălți-Leadoveni International Airport|47.838|27.781|3|medium|0
LUBM||Mărculeşti|MD|MD-FR|Mărculești Air Base|47.863|28.213|5|medium|0
LUCH||Cahul|MD|MD-CH|Cahul International Airport|45.844|28.264|4|medium|0
LUKK|RMO|Chişinău|MD|MD-CU|Chişinău International Airport|46.928|28.932|3|large|1
LWOH|OHD|Ohrid|MK|MK-003|Ohrid St. Paul the Apostle Airport|41.180|20.742|4|medium|1
LWSK|SKP|Ilinden|MK|MK-008|Skopje International Airport|41.958|21.623|3|large|1
LXGB|GIB|Gibraltar|GI|GI-U-A|Gibraltar Airport|36.152|-5.350|1|large|1
LYBE|BEG|Belgrade|RS|RS-00|Belgrade Nikola Tesla Airport|44.818|20.309|1|large|1
LYBT|BJY|Zemun|RS|RS-00|Batajnica Air Base|44.935|20.258|6|medium|0
LYKV|KVO|Kraljevo|RS|RS-18|Morava Airport|43.818|20.587|3|medium|1
LYNI|INI|Niš|RS|RS-20|Niš Constantine the Great Airport|43.337|21.856|3|large|1
LYPG|TGD|Podgorica|ME|ME-16|Podgorica Airport / Podgorica Golubovci Airbase|42.359|19.252|5|large|1
LYTV|TIV|Tivat|ME|ME-19|Tivat Airport|42.405|18.723|2|medium|1
LYUZ|UZC|Stapari|RS|RS-16|Ponikve Airport|43.899|19.698|4|medium|0
LYVR||Vršac|RS|RS-04|Vršac Airfield|45.148|21.309|4|small|0
LZIB|BTS|Bratislava|SK|SK-BL|M. R. Štefánik Airport|48.170|17.213|4|large|1
LZKC||Kamenica nad Cirochou|SK|SK-PV|Kamenica nad Cirochou Airfield|48.936|21.994|3|small|0
LZKZ|KSC|Košice|SK|SK-KI|Košice International Airport|48.663|21.241|4|medium|1
LZLU|LUE|Lučenec|SK|SK-BC|Lučenec Airfield|48.339|19.736|5|small|0
LZNI||Nitra|SK|SK-NJ|Nitra Airfield|48.279|18.133|5|small|0
LZPE||Prievidza|SK|SK-TC|Prievidza Airfield|48.766|18.587|6|small|0
LZPP|PZY|Piešťany|SK|SK-TA|Piešťany Airport|48.625|17.828|3|medium|0
LZSL|SLD|Sliač|SK|SK-BC|Sliač Airport|48.638|19.134|4|medium|1
LZTT|TAT|Poprad|SK|SK-PV|Poprad-Tatry Airport|49.071|20.241|3|medium|1
LZZI|ILZ|Dolný Hričov|SK|SK-ZI|Žilina-Dolný Hričov Airport|49.233|18.613|4|medium|0
MBGT|GDT|Cockburn Town|TC|TC-GT|JAGS McCartney International Airport|21.445|-71.142|3|medium|1
MBPV|PLS|Providenciales|TC|TC-PR|Providenciales International Airport|21.774|-72.268|1|large|1
MBSC|XSC|South Caicos|TC|TC-SC|South Caicos Airport|21.516|-71.529|6|medium|1
MDAB|EPS|Arroyo Barril|DO|DO-20|Arroyo Barril Airport|19.199|-69.430|3|small|0
MDBH|BRX|Barahona|DO|DO-04|Maria Montez International Airport|18.251|-71.120|3|medium|1
MDCY|AZS|Samana|DO|DO-20|Samaná El Catey International Airport|19.269|-69.737|5|medium|1
MDJB|JBQ|La Isabela|DO|DO-01|La Isabela International Airport|18.573|-69.986|6|medium|1
MDLR|LRM|La Romana|DO|DO-12|Casa De Campo International Airport|18.452|-68.911|4|large|1
MDPC|PUJ|Punta Cana|DO|DO-11|Punta Cana International Airport|18.567|-68.365|3|large|1
MDPP|POP|Puerto Plata|DO|DO-18|Gregorio Luperon International Airport|19.758|-70.570|3|medium|1
MDSD|SDQ|Santo Domingo|DO|DO-01|Las Américas International Airport|18.430|-69.669|1|large|1
MDST|STI|Santiago|DO|DO-25|Cibao International Airport|19.404|-70.604|4|large|1
MGCB|CBV|Coban|GT|GT-AV|Coban Airport|15.469|-90.407|3|medium|0
MGCP||Champerico|GT|GT-RE|Champerico Airport|14.307|-91.900|5|small|0
MGES||Esquipulas|GT|GT-CQ|Esquipulas Airport|14.568|-89.326|6|small|0
MGGT|GUA|Guatemala City|GT|GT-GU|La Aurora International Airport|14.583|-90.528|2|large|1
MGHT|HUG|Huehuetenango|GT|GT-HU|Huehuetenango Airport|15.317|-91.506|3|small|1
MGMM|FRS|San Benito|GT|GT-PE|Mundo Maya International Airport|16.914|-89.866|2|medium|1
MGPB|PBR|Puerto Barrios|GT|GT-IZ|Puerto Barrios Airport|15.731|-88.584|3|medium|1
MGQZ|AAZ|Quezaltenango|GT|GT-QZ|Quezaltenango Airport|14.866|-91.502|4|small|1
MGRT|RER|Retalhuleu|GT|GT-RE|Retalhuleu Airport|14.521|-91.697|3|medium|1
MGSJ|GSJ|Puerto San José|GT|GT-ES|San José Airport|13.936|-90.836|3|medium|0
MGZA||Zacapa|GT|GT-ZA|Zacapa Airport|14.960|-89.539|6|small|0
MHCA||Catacamas|HN|HN-OL|Catacamas Airport|14.917|-85.900|2|small|0
MHIC||Del Cisne Island|HN|HN-IB|Islas Del Cisne Airport|17.407|-83.933|9|small|0
MHLC|LCE|La Ceiba|HN|HN-AT|Golosón International Airport|15.742|-86.853|3|medium|1
MHLE|LEZ|La Esperanza|HN|HN-IN|La Esperanza Airport|14.291|-88.175|3|small|0
MHLM|SAP|San Pedro Sula|HN|HN-CR|Ramón Villeda Morales International Airport|15.453|-87.924|2|large|1
MHML||Monte Líbano|HN|HN-CH|Monte Libano Airport|13.179|-87.186|6|small|0
MHNJ|GJA|Guanaja|HN|HN-IB|La Laguna Airport|16.445|-85.907|9|medium|1
MHPL|PEU|Puerto Lempira|HN|HN-GD|Puerto Lempira Airport|15.262|-83.781|1|small|1
MHPR|XPL|Palmerola|HN|HN-CM|Palmerola International Airport|14.382|-87.621|4|large|1
MHRC|RUY|Copán Ruinas|HN|HN-CP|Rioamarillo Airport|14.915|-89.008|99|small|0
MHRO|RTB|Coxen Hole|HN|HN-IB|Juan Manuel Gálvez International Airport|16.317|-86.523|3|large|1
MHTE|TEA|Tela|HN|HN-AT|Tela Airport|15.776|-87.476|4|medium|0
MHTG|TGU|Tegucigalpa|HN|HN-FM|Toncontín Airport|14.061|-87.217|3|medium|1
MHYR|ORO|Yoro|HN|HN-YO|Yoro Airport|15.127|-87.135|3|small|0
MKJP|KIN|Kingston|JM|JM-01|Norman Manley International Airport|17.936|-76.787|2|large|1
MKJS|MBJ|Montego Bay|JM|JM-08|Sangster International Airport|18.503|-77.913|3|large|1
MMAA|ACA|Acapulco|MX|MX-GRO|General Juan N. Álvarez International Airport|16.757|-99.753|2|large|1
MMAN|NTR|Monterrey|MX|MX-NLE|Del Norte International Airport|25.866|-100.237|6|medium|0
MMAS|AGU|Aguascalientes|MX|MX-AGU|Aguascalientes International Airport|21.700|-102.318|2|large|1
MMBT|HUX|Huatulco|MX|MX-OAX|Bahías de Huatulco International Airport|15.775|-96.260|4|large|1
MMCB|CVJ|Temixco|MX|MX-MOR|General Mariano Matamoros International Airport|18.834|-99.262|4|medium|0
MMCE|CME|Ciudad del Carmen|MX|MX-CAM|Ciudad del Carmen International Airport|18.652|-91.799|3|medium|1
MMCL|CUL|Culiacán|MX|MX-SIN|Bachigualato Federal International Airport|24.765|-107.475|2|large|1
MMCM|CTM|Chetumal|MX|MX-ROO|Chetumal International Airport|18.505|-88.328|3|medium|1
MMCN|CEN|Ciudad Obregón|MX|MX-SON|Ciudad Obregón International Airport|27.393|-109.833|3|medium|1
MMCP|CPE|Campeche|MX|MX-CAM|Ingeniero Alberto Acuña Ongay International Airport|19.816|-90.500|3|medium|1
MMCS|CJS|Ciudad Juárez|MX|MX-CHH|Abraham González International Airport|31.637|-106.429|5|large|1
MMCT|CZA|Tinúm|MX|MX-YUC|Chichén Itzá International Airport|20.641|-88.446|3|small|0
MMCU|CUU|Chihuahua|MX|MX-CHH|General Roberto Fierro Villalobos International Airport|28.703|-105.964|0|large|1
MMCV|CVM|Ciudad Victoria|MX|MX-TAM|General Pedro Jose Mendez International Airport|23.703|-98.956|2|medium|1
MMCZ|CZM|Cozumel|MX|MX-ROO|Cozumel International Airport|20.515|-86.929|4|large|1
MMDO|DGO|Durango|MX|MX-DUR|General Guadalupe Victoria International Airport|24.125|-104.528|2|medium|1
MMEP|TPQ|Tepic|MX|MX-NAY|Amado Nervo National Airport|21.420|-104.842|3|medium|1
MMES|ESE|Ensenada|MX|MX-BCN|Ensenada International Airport / El Ciprés Air Base|31.795|-116.602|3|medium|0
MMGA||Bocoyna|MX|MX-CHH|Creel International Airport / Barrancas del Cobre Regional Airport|27.725|-107.652|8|medium|0
MMGL|GDL|Guadalajara|MX|MX-JAL|Guadalajara International Airport|20.523|-103.310|1|large|1
MMGM|GYM|Guaymas|MX|MX-SON|General José María Yáñez International Airport|27.969|-110.925|1|medium|1
MMHO|HMO|Hermosillo|MX|MX-SON|General Ignacio L. Pesqueira International Airport|29.093|-111.053|3|large|1
MMIA|CLQ|Colima|MX|MX-COL|Licenciado Miguel de la Madrid International Airport|19.277|-103.577|3|medium|1
MMIO|SLW|Saltillo|MX|MX-COA|Plan de Guadalupe International Airport|25.538|-100.928|4|medium|1
MMIT|IZT|Ixtepec|MX|MX-OAX|General Antonio Cárdenas Rodríguez National Airport / Ixtepec Air Base|16.446|-95.094|3|medium|1
MMLM|LMM|Los Mochis|MX|MX-SIN|Valle del Fuerte International Airport|25.686|-109.081|3|medium|1
MMLO|BJX|Silao|MX|MX-GUA|Guanajuato International Airport|20.993|-101.480|3|large|1
MMLP|LAP|La Paz|MX|MX-BCS|Manuel Márquez de León International Airport|24.072|-110.363|1|medium|1
MMLT|LTO|Loreto|MX|MX-BCS|Loreto International Airport|25.990|-111.348|2|large|1
MMMA|MAM|Matamoros|MX|MX-TAM|General Servando Canales International Airport|25.770|-97.525|5|medium|1
MMMD|MID|Mérida|MX|MX-YUC|Manuel Crescencio Rejón International Airport|20.930|-89.645|0|large|1
MMML|MXL|Mexicali|MX|MX-BCN|General Rodolfo Sánchez Taboada International Airport|32.631|-115.243|4|medium|1
MMMM|MLM|Morelia|MX|MX-MIC|General Francisco J. Mujica International Airport|19.850|-101.025|2|large|1
MMMT|MTT|Cosoleacaque|MX|MX-VER|Minatitlán/Coatzacoalcos International Airport|18.103|-94.581|1|medium|1
MMMV|LOV|Monclova|MX|MX-COA|Monclova International Airport|26.956|-101.470|3|medium|0
MMMX|MEX|Mexico City|MX|MX-DIF|Mexico City Benito Juárez International Airport|19.436|-99.070|0|large|1
MMMY|MTY|Monterrey|MX|MX-NLE|Monterrey International Airport|25.779|-100.107|2|large|1
MMMZ|MZT|Mazatlàn|MX|MX-SIN|General Rafael Buelna International Airport|23.163|-106.265|2|large|1
MMNG|NOG|Nogales|MX|MX-SON|Nogales International Airport|31.226|-110.977|9|medium|0
MMNL|NLD|Nuevo Laredo|MX|MX-TAM|Quetzalcóatl International Airport|27.444|-99.571|5|medium|1
MMOX|OAX|Oaxaca|MX|MX-OAX|Xoxocotlán International Airport|16.999|-96.726|2|large|1
MMPA|PAZ|Poza Rica|MX|MX-VER|El Tajín National Airport|20.603|-97.461|5|medium|1
MMPB|PBC|Puebla|MX|MX-PUE|Hermanos Serdán International Airport|19.158|-98.372|4|large|1
MMPE|PPE|Puerto Peñasco|MX|MX-SON|Mar de Cortés International Airport|31.352|-113.305|3|small|1
MMPG|PDS|Piedras Negras|MX|MX-COA|Piedras Negras International Airport|28.628|-100.535|5|medium|1
MMPN|UPN|Uruapan|MX|MX-MIC|Uruapan - Licenciado y General Ignacio Lopez Rayon International Airport|19.397|-102.039|4|medium|1
MMPQ|PQM|Palenque|MX|MX-CHP|Palenque International Airport|17.533|-92.015|4|small|0
MMPR|PVR|Puerto Vallarta|MX|MX-JAL|Puerto Vallarta International Airport|20.680|-105.254|2|large|1
MMPS|PXM|Puerto Escondido|MX|MX-OAX|Puerto Escondido International Airport|15.877|-97.089|3|medium|1
MMQT|QRO|Querétaro|MX|MX-QUE|Querétaro Intercontinental Airport|20.619|-100.186|3|large|1
MMRX|REX|Reynosa|MX|MX-TAM|General Lucio Blanco International Airport|26.009|-98.228|5|medium|1
MMSD|SJD|San José del Cabo|MX|MX-BCS|Los Cabos International Airport|23.152|-109.721|5|large|1
MMSL|CSW|Cabo San Lucas|MX|MX-BCS|Cabo San Lucas International Airport|22.949|-109.939|3|medium|1
MMSM|NLU|Mexico City|MX|MX-MEX|Felipe Ángeles International Airport|19.744|-99.015|5|large|1
MMSP|SLP|San Luis Potosí|MX|MX-SLP|Ponciano Arriaga International Airport|22.262|-100.936|3|medium|1
MMTB||Tuxtla Gutiérrez|MX|MX-CHP|Terán Air Base|16.740|-93.173|6|medium|0
MMTC|TRC|Torreón|MX|MX-COA|Francisco Sarabia Tinoco International Airport|25.562|-103.405|1|medium|1
MMTG|TGZ|Tuxtla Gutiérrez|MX|MX-CHP|Angel Albino Corzo International Airport|16.562|-93.026|2|medium|1
MMTJ|TIJ|Tijuana|MX|MX-BCN|General Abelardo L. Rodriguez International Airport|32.541|-116.970|7|large|1
MMTL|TQO|Tulum|MX|MX-ROO|Felipe Carrillo Puerto International Airport Tulum|20.172|-87.660|4|large|1
MMTM|TAM|Ciudad Madero|MX|MX-TAM|General Francisco Javier Mina International Airport|22.293|-97.867|1|medium|1
MMTO|TLC|Toluca|MX|MX-MEX|Adolfo López Mateos International Airport|19.337|-99.566|5|large|1
MMTP|TAP|Tapachula|MX|MX-CHP|Tapachula International Airport|14.795|-92.370|2|medium|1
MMUN|CUN|Cancún|MX|MX-ROO|Cancún International Airport|21.041|-86.873|2|large|1
MMVA|VSA|Villahermosa|MX|MX-TAB|Carlos Rovirosa Pérez International Airport|17.994|-92.818|3|large|1
MMVR|VER|Veracruz|MX|MX-VER|General Heriberto Jara International Airport|19.140|-96.189|2|large|1
MMZC|ZCL|Zacatecas|MX|MX-ZAC|General Leobardo C. Ruiz International Airport|22.895|-102.687|3|medium|1
MMZH|ZIH|Ixtapa|MX|MX-GRO|Ixtapa-Zihuatanejo International Airport|17.602|-101.461|3|large|1
MMZO|ZLO|Manzanillo|MX|MX-COL|Playa de Oro International Airport|19.145|-104.559|3|medium|1
MMZP||Zapopan|MX|MX-JAL|Zapopan Air Force Base|20.748|-103.463|5|small|0
MNBL|BEF|Bluefields|NI|NI-AS|Bluefields Airport|11.991|-83.774|2|medium|1
MNCH||Chinandega|NI|NI-CI|Chinandega Germán Pomares Ordóñez Airport|12.640|-87.138|3|small|0
MNJG||Jinotega|NI|NI-JI|Jinotega|13.086|-85.988|3|small|0
MNMG|MGA|Managua|NI|NI-MN|Augusto C. Sandino (Managua) International Airport|12.142|-86.168|2|large|1
MNPC|PUZ|Puerto Cabezas|NI|NI-AN|Puerto Cabezas Airport|14.047|-83.387|3|medium|1
MNRS||Rivas|NI|NI-RI|Rivas|11.428|-85.839|3|small|0
MPBO|BOC|Isla Colón|PA|PA-1|Bocas del Toro "Isla Colón" International Airport|9.341|-82.251|3|medium|1
MPCH|CHX|Changuinola|PA|PA-1|Changuinola Captain Manuel Niño International Airport|9.459|-82.515|5|medium|1
MPDA|DAV|David|PA|PA-4|Enrique Malek International Airport|8.389|-82.436|2|medium|1
MPEJ|ONX|Colón|PA|PA-3|Enrique Adolfo Jimenez Airport|9.357|-79.867|5|medium|1
MPFS||Fort Sherman|PA|PA-3|Fort Sherman Airport|9.365|-79.950|9|small|0
MPMG|PAC|Albrook|PA|PA-8|Marcos A. Gelabert International Airport|8.973|-79.556|6|medium|1
MPOA|PUE|Puerto Obaldía|PA|PA-GY|Puerto Obaldía Airport|8.669|-77.417|9|small|0
MPPA|BLB|Panamá City|PA|PA-10|Panamá Pacífico International Airport|8.915|-79.600|5|medium|1
MPSA|SYP|Santiago|PA|PA-9|Ruben Cantu Airport|8.086|-80.945|9|medium|0
MPSM|RIH|Río Hato|PA|PA-2|Scarlett Martinez International Airport|8.376|-80.128|3|small|1
MPTO|PTY|Tocumen|PA|PA-8|Tocumen International Airport|9.071|-79.383|1|large|1
MRCH|JAP|Puntarenas|CR|CR-P|Chacarita Airport|9.981|-84.773|4|small|0
MRLB|LIR|Liberia|CR|CR-G|Daniel Oduber Quirós International Airport|10.593|-85.544|3|large|1
MRLM|LIO|Limón|CR|CR-L|Limón International Airport|9.958|-83.022|3|medium|1
MRNC|NCT|Nicoya/Guanacate|CR|CR-G|Guanacaste Airport|10.139|-85.446|9|small|0
MROC|SJO|San José (Alajuela)|CR|CR-A|Juan Santamaría International Airport|9.994|-84.209|0|large|1
MRPM|PMZ|Palmar Sur|CR|CR-P|Palmar Sur Airport|8.951|-83.469|9|medium|0
MRPV|SYQ|San Jose|CR|CR-SJ|Tobías Bolaños International Airport|9.957|-84.140|6|medium|1
MSAC||San Miguel|SV|SV-SM|La Aramuaca Airport|13.448|-88.120|5|small|0
MSLP|SAL|San Salvador (San Luis Talpa)|SV|SV-PA|El Salvador International Airport Saint Óscar Arnulfo Romero y Galdámez|13.444|-89.056|1|large|1
MSSA||Santa Ana|SV|SV-SA|El Palmer Airport|14.067|-89.632|4|small|0
MSSM||San Miguel|SV|SV-SM|El Papalon Airport|13.444|-88.127|4|small|0
MSSS|ILS|San Salvador|SV|SV-SS|Ilopango International Airport|13.700|-89.120|4|medium|1
MTCH|CAP|Cap Haitien|HT|HT-ND|Cap Haitien International Airport|19.726|-72.201|3|large|1
MTPP|PAP|Port-au-Prince|HT|HT-OU|Toussaint Louverture International Airport|18.580|-72.293|2|large|1
MUBA|BCA|Baracoa|CU|CU-14|Gustavo Rizo Airport|20.365|-74.506|9|medium|1
MUBY|BYM|Bayamo|CU|CU-12|Carlos Manuel de Cespedes Airport|20.396|-76.621|9|medium|1
MUCA|AVI|Ciro Redondo|CU|CU-08|Máximo Gómez Airport|22.027|-78.790|4|medium|0
MUCC|CCC|Cayo Coco|CU|CU-08|Jardines Del Rey Airport|22.461|-78.328|3|medium|1
MUCF|CFG|Cienfuegos|CU|CU-06|Jaime Gonzalez Airport|22.150|-80.414|4|medium|1
MUCL|CYO|Cayo Largo del Sur|CU|CU-99|Vilo Acuña International Airport|21.617|-81.546|3|medium|1
MUCM|CMW|Camaguey|CU|CU-09|Ignacio Agramonte International Airport|21.420|-77.848|2|large|1
MUCU|SCU|Santiago|CU|CU-13|Antonio Maceo International Airport|19.975|-75.836|1|large|1
MUGM|NBW|Guantanamo Bay Naval Station|CU|CU-14|Leeward Point Field|19.907|-75.207|4|medium|0
MUGT|GAO|Guantánamo|CU|CU-14|Mariana Grajales Airport|20.085|-75.158|9|medium|0
MUHA|HAV|Havana|CU|CU-03|José Martí International Airport|22.989|-82.409|1|large|1
MUHG|HOG|Holguin|CU|CU-11|Frank Pais International Airport|20.785|-76.316|3|large|1
MUMO|MOA|Moa|CU|CU-11|Orestes Acosta Airport|20.654|-74.922|9|medium|0
MUMZ|MZO|Manzanillo|CU|CU-12|Sierra Maestra International Airport|20.289|-77.088|3|medium|1
MUNG|GER|Nueva Gerona|CU|CU-99|Rafael Cabrera Airport|21.835|-82.784|9|medium|1
MUPB|UPB|Havana|CU|CU-15|Playa Baracoa Airport|23.033|-82.579|6|medium|0
MUSC|SNU|Santa Clara|CU|CU-05|Abel Santamaria International Airport|22.492|-79.943|3|large|1
MUVR|VRA|Matanzas|CU|CU-04|Juan Gualberto Gomez International Airport|23.034|-81.435|3|large|1
MUVT|VTU|Las Tunas|CU|CU-10|Hermanos Ameijeiras Airport|20.988|-76.936|4|medium|1
MWCB|CYB|West End|KY|KY-CB|Charles Kirkconnell International Airport|19.687|-79.883|3|medium|1
MWCR|GCM|George Town|KY|KY-GC|Owen Roberts International Airport|19.293|-81.358|0|large|1
MYAF|ASD|Andros Town|BS|BS-NS|Andros Town Airport|24.698|-77.796|5|medium|1
MYBS|BIM|South Bimini|BS|BS-BI|South Bimini Airport|25.700|-79.265|9|medium|1
MYCB|TBI|Cat Island|BS|BS-CI|New Bight Airport|24.315|-75.452|4|medium|1
MYEM|GHB|Governor's Harbour|BS|BS-CE|Governor's Harbour Airport|25.285|-76.331|3|medium|1
MYGF|FPO|Freeport|BS|BS-FP|Grand Bahama International Airport|26.558|-78.696|3|large|1
MYGW|WTD|West End|BS|BS-WG|West End Airport|26.685|-78.975|9|small|0
MYIG|IGA|Matthew Town|BS|BS-IN|Inagua Airport|20.975|-73.667|3|medium|1
MYNN|NAS|Nassau|BS|BS-NP|Lynden Pindling International Airport|25.039|-77.466|2|large|1
MYSM|ZSA|San Salvador|BS|BS-SS|San Salvador International Airport|24.063|-74.523|3|large|1
MZBZ|BZE|Belize City|BZ|BZ-BZ|Philip S. W. Goldson International Airport|17.540|-88.304|1|large|1
NCAI|AIT|Aitutaki|CK|CK-U-A|Aitutaki Airport|-18.837|-159.761|3|small|1
NCAT|AIU|Atiu Island|CK|CK-U-A|Enua Airport|-19.968|-158.119|5|small|1
NCMG|MGS|Mangaia Island|CK|CK-U-A|Mangaia Island Airport|-21.896|-157.907|3|small|0
NCMH|MHX|Manihiki Island|CK|CK-U-A|Manihiki Island Airport|-10.381|-160.999|0|small|1
NCMK|MUK|Mauke Island|CK|CK-U-A|Mauke Airport|-20.136|-157.345|2|small|1
NCMR|MOI|Mitiaro Island|CK|CK-U-A|Mitiaro Island Airport|-19.843|-157.703|4|small|1
NCPK|PZK|Pukapuka Atoll|CK|CK-U-A|Pukapuka Island Airport|-10.915|-165.839|1|small|0
NCPY|PYE|Penrhyn Island|CK|CK-U-A|Tongareva Airport|-9.014|-158.032|2|small|0
NCRG|RAR|Avarua|CK|CK-U-A|Rarotonga International Airport|-21.203|-159.806|1|large|1
NFFN|NAN|Nadi|FJ|FJ-W|Nadi International Airport|-17.762|177.438|0|large|1
NFKD|KDV|Vunisea|FJ|FJ-E|Vunisea Airport|-19.058|178.157|4|small|1
NFNA|SUV|Nausori|FJ|FJ-C|Nausori International Airport|-18.044|178.561|3|large|1
NFNK|LKB|Lakeba Island|FJ|FJ-E|Lakeba Island Airport|-18.199|-178.817|3|small|1
NFNL|LBS|Labasa|FJ|FJ-N|Labasa Airport|-16.467|179.340|3|medium|1
NFNM|TVU|Matei|FJ|FJ-N|Matei Airport|-16.691|-179.877|4|small|1
NFNR|RTA|Rotuma|FJ|FJ-R|Rotuma Airport|-12.483|177.071|2|small|1
NFNS|SVU|Savusavu|FJ|FJ-N|Savusavu Airport|-16.803|179.341|4|small|1
NFTF|TBU|Nuku'alofa|TO|TO-04|Fua'amotu International Airport|-21.241|-175.149|1|large|1
NFTL|HPA|Lifuka|TO|TO-02|Lifuka Island Airport|-19.777|-174.341|3|medium|1
NFTO|NFO|Angaha, Niuafo'ou Island|TO|TO-03|Mata'aho Airport|-15.571|-175.631|3|small|0
NFTP|NTT|Niuatoputapu|TO|TO-03|Kuini Lavenia Airport|-15.977|-173.791|2|small|1
NFTV|VAV|Vava'u Island|TO|TO-05|Vava'u International Airport|-18.585|-173.962|4|large|1
NFVB|VBV|Vanua Balavu|FJ|FJ-E|Vanua Balavu Airport|-17.269|-178.976|4|small|1
NGBR|BEZ|Beru|KI|KI-G|Beru Airport|-1.355|176.007|9|small|0
NGFU|FUN|Funafuti|TV|TV-FUN|Funafuti International Airport|-8.524|179.197|1|medium|1
NGTA|TRW|South Tarawa|KI|KI-G|Bonriki International Airport|1.382|173.147|2|large|1
NGTR|AIS|Arorae Island|KI|KI-G|Arorae Island Airport|-2.616|176.802|9|small|0
NGTU|BBG|Butaritari|KI|KI-G|Butaritari Airport|3.086|172.811|9|small|1
NIUE|IUE|Alofi|NU|NU-U-A|Niue International Airport|-19.080|-169.923|1|medium|1
NLWF|FUT|Futuna Island|WF|WF-U-A|Pointe Vele Airport|-14.312|-178.066|9|small|1
NLWW|WLS|Wallis Island|WF|WF-U-A|Hihifo Airport|-13.239|-176.199|2|large|1
NSFA|APW|Apia|WS|WS-AA|Faleolo International Airport|-13.830|-172.008|3|large|1
NSTU|PPG|Pago Pago|AS|AS-WT|Pago Pago International Airport|-14.331|-170.710|0|large|1
NTAA|PPT|Papeete|PF|PF-U-A|Fa'a'ā International Airport|-17.553|-149.607|0|large|1
NTAT|TUB||PF|PF-U-A|Tubuai Airport|-23.365|-149.524|9|medium|1
NTTB|BOB|Motu Mute|PF|PF-U-A|Bora Bora Airport|-16.444|-151.751|9|medium|1
NTTG|RGI||PF|PF-U-A|Rangiroa Airport|-14.954|-147.661|9|medium|1
NTTO|HOI|Otepa|PF|PF-U-A|Hao Airport|-18.075|-140.946|9|medium|1
NTTX|UOA|Moruroa Atoll|PF|PF-TG|Moruroa Airport|-21.810|-138.813|9|small|0
NVSC|SLH|Sola|VU|VU-TOB|Sola Airport|-13.852|167.537|3|small|1
NVSG|LOD|Longana|VU|VU-PAM|Longana Airport|-15.307|167.967|4|small|1
NVSL|LPM|Lamap|VU|VU-MAP|Lamap Airport|-16.461|167.829|3|small|1
NVSP|NUS|Norsup|VU|VU-MAP|Norsup Airport|-16.080|167.401|4|small|1
NVSS|SON|Luganville|VU|VU-SAM|Santo Pekoa International Airport|-15.505|167.220|1|medium|1
NVVA|AUY|Anatom Island|VU|VU-TAE|Aneityum Airport|-20.249|169.771|2|small|0
NVVV|VLI|Port Vila|VU|VU-SEE|Bauerfield International Airport|-17.699|168.320|2|large|1
NVVW|TAH|Tanna Island|VU|VU-TAE|Whitegrass Airport|-19.455|169.224|3|medium|1
NWWE|ILP|Île des Pins|NC|NC-03|Île des Pins Airport|-22.589|167.456|9|medium|1
NWWK|KOC|Koumac|NC|NC-02|Koumac Airport|-20.546|164.256|9|small|1
NWWL|LIF|Lifou|NC|NC-01|Lifou Airport|-20.775|167.239|9|medium|1
NWWR|MEE|Maré|NC|NC-01|Maré Airport|-21.482|168.038|9|medium|1
NWWV|UVE|Ouvéa|NC|NC-01|Ouvéa Airport|-20.641|166.573|9|medium|1
NWWW|NOU|Nouméa (La Tontouta)|NC|NC-03|La Tontouta International Airport|-22.015|166.213|0|large|1
NZAA|AKL|Auckland|NZ|NZ-AUK|Auckland International Airport|-37.012|174.786|0|large|1
NZCH|CHC|Christchurch|NZ|NZ-CAN|Christchurch International Airport|-43.489|172.532|1|large|1
NZCI|CHT|Te One|NZ|NZ-WGN|Inia William Tuuta Memorial Airport|-43.812|-176.465|9|medium|1
NZDN|DUD|Dunedin|NZ|NZ-OTA|Dunedin International Airport|-45.929|170.198|9|medium|1
NZFX||McMurdo Station|AQ|AQ-U-A|Phoenix Airfield|-77.956|166.767|1|small|0
NZGS|GIS|Gisborne|NZ|NZ-GIS|Gisborne Airport|-38.663|177.978|9|medium|1
NZHK|HKK||NZ|NZ-WTC|Hokitika Airfield|-42.714|170.985|9|medium|1
NZHN|HLZ|Hamilton|NZ|NZ-WKO|Hamilton International Airport|-37.867|175.332|6|medium|1
NZKI|KBZ||NZ|NZ-CAN|Kaikoura Airport|-42.425|173.605|9|small|0
NZNP|NPL|New Plymouth|NZ|NZ-TKI|New Plymouth Airport|-39.009|174.179|9|medium|1
NZNV|IVC|Invercargill|NZ|NZ-STL|Invercargill Airport|-46.412|168.313|9|medium|1
NZOH|OHA||NZ|NZ-MWT|RNZAF Base Ohakea|-40.206|175.388|3|medium|0
NZPP|PPQ||NZ|NZ-WGN|Paraparaumu Airport|-40.905|174.989|9|medium|0
NZRN||Ranfurly|NZ|NZ-OTA|Ranfurly Medical Centre Heliport|-45.130|170.111|9|heliport|0
NZRO|ROT|Rotorua|NZ|NZ-BOP|Rotorua Regional Airport|-38.109|176.317|9|medium|1
NZSP||Amundsen-Scott South Pole Station|AQ|AQ-U-A|Amundsen–Scott South Pole Station Airport|-90.000|-1.000|0|medium|0
NZTG|TRG|Tauranga|NZ|NZ-BOP|Tauranga Airport|-37.672|176.196|9|medium|1
NZWD||McMurdo Station|AQ|AQ-U-A|Williams Field Skiway|-77.867|167.057|6|medium|0
NZWN|WLG|Wellington|NZ|NZ-WGN|Wellington International Airport|-41.327|174.807|2|large|1
NZWP|||NZ|NZ-AUK|RNZAF Base Auckland-Whenuapai|-36.788|174.630|6|medium|0
OAFR|FAH|Farah|AF|AF-FRA|Farah Airport|32.367|62.165|9|small|0
OAFZ|FBD|Fayzabad|AF|AF-BDS|Fayzabad Airport|37.122|70.520|2|small|1
OAHR|HEA|Guzara|AF|AF-HER|Herat - Khwaja Abdullah Ansari International Airport|34.210|62.228|2|large|1
OAIX|OAI|Bagram|AF|AF-PAR|Bagram Airfield|34.946|69.265|5|medium|0
OAJL|JAA|Jalalabad|AF|AF-NAN|Jalalabad Airport|34.400|70.499|3|medium|0
OAKB|KBL|Kabul|AF|AF-KAB|Kabul International Airport|34.566|69.212|2|large|1
OAKN|KDH|Kandahar|AF|AF-KAN|Ahmad Shah Baba International Airport|31.506|65.848|1|large|1
OAMS|MZR|Mazar-i-Sharif|AF|AF-BAL|Mazar-i-Sharif International Airport|36.704|67.210|3|large|1
OASD|OAH|Shindand|AF|AF-FRA|Shindand Air Base|33.391|62.261|9|small|0
OASG||Sheberghan|AF|AF-JOW|Sheberghan Airport|36.751|65.913|9|small|0
OAUZ|UND|Kunduz|AF|AF-KDZ|Kunduz Airport|36.665|68.911|3|medium|0
OBBI|BAH|Manama|BH|BH-15|Bahrain International Airport|26.267|50.638|4|large|1
OEAB|AHB|Abha|SA|SA-14|Abha International Airport|18.240|42.657|5|large|1
OEAH|HOF|Hofuf|SA|SA-04|Al-Ahsa International Airport|25.285|49.485|3|large|1
OEAO|ULH|Al-Ula|SA|SA-03|Al-Ula International Airport|26.484|38.117|3|large|1
OEBA|ABT|Al-Baha|SA|SA-11|King Saud Bin Abdulaziz (Al Baha) Airport|20.299|41.636|3|medium|1
OEBH|BHH|Bisha|SA|SA-14|Bisha Airport|19.984|42.621|2|medium|1
OEDF|DMM|Ad Dammam|SA|SA-04|King Fahd International Airport|26.469|49.798|6|large|1
OEDM|DWD|Dawadmi|SA|SA-01|Dawadmi Domestic Airport|24.450|44.121|3|medium|1
OEDR|DHA|Dhahran|SA|SA-04|King Abdulaziz Air Base|26.265|50.152|2|large|0
OEGN|GIZ|Jizan|SA|SA-09|Jizan Regional Airport / King Abdullah bin Abdulaziz Airport|16.901|42.586|1|medium|1
OEGS|ELQ|Qassim|SA|SA-05|Prince Naif bin Abdulaziz International Airport|26.303|43.774|3|large|1
OEGT|URY|Gurayat|SA|SA-12|Gurayat Domestic Airport|31.412|37.279|3|medium|1
OEHL|HAS|Hail|SA|SA-06|Hail International Airport|27.438|41.686|2|large|1
OEJB||Jubail|SA|SA-04|Jubail Airport|27.039|49.405|4|medium|0
OEJN|JED|Jeddah|SA|SA-02|King Abdulaziz International Airport|21.680|39.157|0|large|1
OEKJ||Al Kharj|SA|SA-01|Al Kharj Airport|24.061|47.411|8|small|0
OEKK|KMC|King Khaled Military City|SA|SA-04|King Khaled Military City Airport|27.901|45.528|4|medium|1
OEKM|KMX|Khamis Mushait|SA|SA-14|King Khalid Air Base|18.297|42.804|3|medium|0
OEMA|MED|Medina|SA|SA-03|Prince Mohammad Bin Abdulaziz Airport|24.553|39.705|2|large|1
OENG|EAM|Najran|SA|SA-10|Najran Domestic Airport|17.611|44.419|3|medium|1
OENN|NUM|Sharma|SA|SA-07|Neom Bay Airport|27.924|35.294|6|large|1
OEPA|AQI|Qaisumah|SA|SA-04|Qaisumah–Hafar Al-Batin International Airport|28.336|46.127|2|large|1
OEPS|AKH|Al Kharj|SA|SA-01|Prince Sultan Air Base|24.063|47.581|3|medium|0
OERF|RAH|Rafha|SA|SA-08|Rafha Domestic Airport|29.626|43.491|3|medium|1
OERK|RUH|Riyadh|SA|SA-01|King Khalid International Airport|24.958|46.699|1|large|1
OERR|RAE|Arar|SA|SA-08|Arar Domestic Airport|30.907|41.138|3|medium|1
OERS|RSI|Hanak|SA|SA-07|Red Sea International Airport|25.628|37.089|8|large|1
OESH|SHW|Sharurah|SA|SA-10|Sharurah Domestic Airport|17.467|47.121|2|medium|1
OESK|AJF|Al-Jawf|SA|SA-12|Al-Jawf International Airport|29.783|40.101|1|large|1
OETB|TUU|Tabuk|SA|SA-07|Prince Sultan bin Abdulaziz International Airport|28.371|36.625|2|large|1
OETF|TIF|Taif|SA|SA-02|Taif International Airport|21.485|40.544|4|large|1
OETR|TUI|Turaif|SA|SA-08|Turaif Domestic Airport|31.692|38.732|3|medium|1
OEWD|WAE|Wadi Al Dawasir|SA|SA-01|Wadi Al Dawasir Domestic Airport|20.504|45.200|1|medium|1
OEWJ|EJH|Al Wajh|SA|SA-07|Al Wajh Domestic Airport|26.199|36.476|3|medium|1
OEYN|YNB|Yanbu|SA|SA-03|Prince Abdulmohsen Bin Abdulaziz International Airport|24.144|38.063|3|large|1
OIAA|ABD|Abadan|IR|IR-06|Abadan Ayatollah Jami International Airport|30.368|48.230|5|large|1
OIAD|DEF|Dezful|IR|IR-06|Dezful Airport|32.434|48.398|4|medium|1
OIAG|AKW|Omidiyeh|IR|IR-06|Aghajari Airport|30.744|49.677|5|medium|0
OIAH|GCH|Gachsaran|IR|IR-17|Gachsaran Airport|30.334|50.834|3|medium|1
OIAI|QMJ|Masjed Soleyman|IR|IR-06|Shahid Asiyaee Airport|32.002|49.269|4|medium|0
OIAM|MRX|Mahshahr|IR|IR-06|Mahshahr Airport|30.556|49.152|4|medium|1
OIAW|AWZ|Ahvaz|IR|IR-06|Qasem Soleimani International Airport|31.336|48.764|2|large|1
OIBA|AEU|Abu Musa|IR|IR-22|Abu Musa Island Airport|25.876|55.033|5|medium|1
OIBB|BUZ|Bushehr|IR|IR-18|Bushehr Airport|28.945|50.835|3|medium|1
OIBH|IAQ|Imam Hassan|IR|IR-18|Bahregan Airport|29.840|50.273|4|small|0
OIBJ|KNR|Jam|IR|IR-18|Jam Airport|27.820|52.352|5|medium|0
OIBK|KIH|Kish Island|IR|IR-22|Kish International Airport|26.525|53.980|3|large|1
OIBL|BDH|Bandar Lengeh|IR|IR-22|Bandar Lengeh International Airport|26.532|54.825|4|medium|1
OIBP|PGU|Khiyaroo|IR|IR-18|Persian Gulf International Airport|27.380|52.738|3|medium|1
OIBQ|KHK|Khark|IR|IR-18|Khark Airport|29.261|50.322|5|medium|1
OIBS|SXI|Siri|IR|IR-22|Siri Airport|25.909|54.539|4|medium|0
OIBV|LVP|Lavan Airport|IR|IR-22|Lavan Airport|26.811|53.354|4|medium|0
OICC|KSH|Kermanshah|IR|IR-05|Shahid Ashrafi Esfahani Airport|34.346|47.158|4|medium|1
OICI|IIL|Ilam|IR|IR-16|Ilam Airport|33.587|46.405|3|medium|0
OICK|KHD||IR|IR-15|Khoram Abad Airport|33.435|48.283|3|medium|1
OICS|SDG||IR|IR-12|Sanandaj Airport|35.246|47.009|2|medium|1
OIFK|KKS|Kashan|IR|IR-10|Kashan Airport|33.895|51.577|3|medium|1
OIFM|IFN|Isfahan|IR|IR-10|Isfahan Shahid Beheshti International Airport|32.755|51.884|1|large|1
OIFS|CQD|Shahrekord|IR|IR-14|Shahrekord Airport|32.297|50.842|3|medium|0
OIGG|RAS|Rasht|IR|IR-01|Sardar-e-Jangal Airport|37.323|49.618|4|medium|1
OIHH|HDM|Hamadan|IR|IR-13|Hamadan Airport|34.866|48.561|3|medium|1
OIHM||Malayer|IR|IR-13|Malayer Airport|34.283|48.817|4|small|0
OIHR|AJK|Araak|IR|IR-00|Arak Airport|34.138|49.847|3|small|0
OIIE|IKA|Tehran|IR|IR-23|Imam Khomeini International Airport|35.416|51.152|6|large|1
OIII|THR|Tehran|IR|IR-23|Mehrabad International Airport|35.689|51.314|1|large|1
OIIK|GZW|Qazvin|IR|IR-26|Qazvin Airport|36.240|50.047|3|medium|0
OIIP|PYK|Karaj|IR|IR-30|Payam International Airport|35.776|50.827|6|large|1
OIIS|SNX|Semnan|IR|IR-20|Semnan Municipal Airport|35.591|53.495|3|small|1
OIKB|BND|Bandar Abbas|IR|IR-22|Bandar Abbas International Airport|27.218|56.378|2|large|1
OIKK|KER|Kerman|IR|IR-08|Ayatollah Hashemi Rafsanjani International Airport|30.271|56.950|1|large|1
OIKM|BXR|Bam|IR|IR-08|Bam Airport|29.084|58.450|3|medium|1
OIKQ|GSM|Qeshm(Dayrestan)|IR|IR-22|Qeshm International Airport|26.755|55.902|5|large|1
OIKR|RJN|Rafsanjan|IR|IR-08|Rafsanjan Airport|30.298|56.049|4|medium|1
OIMB|XBJ|Birjand|IR|IR-29|Birjand International Airport|32.897|59.281|2|large|1
OIMC|CKT|Sarakhs|IR|IR-09|Sarakhs Airport|36.501|61.065|3|medium|0
OIMD||Gonabad|IR|IR-09|Gonabad Airport|34.350|58.680|4|small|0
OIMH||Torbat-E-Heidarieh|IR|IR-09|Torbat-e Heydarieh Airport|35.267|59.217|9|small|0
OIMJ|RUD|Shahrud|IR|IR-20|Shahrud International Airport|36.425|55.104|4|small|0
OIMM|MHD|Mashhad|IR|IR-09|Mashhad International Airport|36.235|59.643|3|large|1
OIMN|BJB|Bojnord|IR|IR-28|Bojnord Airport|37.493|57.308|4|medium|1
OIMQ||Kashmar|IR|IR-09|Kashmar Ultralight Airport|35.263|58.518|2|small|0
OIMS|AFZ|Sabzevar|IR|IR-09|Sabzevar National Airport|36.168|57.595|4|medium|1
OIMT|TCX|Tabas|IR|IR-21|Tabas Airport|33.668|56.893|3|medium|0
OINE|KLM|Kalaleh|IR|IR-27|Kalaleh Airport|37.383|55.452|3|small|0
OING|GBT|Gorgan|IR|IR-27|Gorgan Airport|36.909|54.401|2|medium|0
OINN|NSH|Nowshahr|IR|IR-02|Nowshahr Airport|36.664|51.463|4|medium|1
OINR|RZR|Ramsar|IR|IR-02|Ramsar Airport|36.907|50.687|3|medium|1
OINZ|SRY|Sari|IR|IR-02|Sari Dasht-e Naz International Airport|36.644|53.189|3|medium|1
OISA||Abadeh|IR|IR-07|Abadeh Airport|31.033|52.786|3|small|0
OISF|FAZ|Fasa|IR|IR-07|Fasa Airport|28.892|53.723|3|medium|0
OISL|LRR|Lar|IR|IR-07|Lar Airport|27.675|54.383|3|medium|1
OISR|LFM|Lamerd|IR|IR-07|Lamerd Airport|27.373|53.189|6|medium|1
OISS|SYZ|Shiraz|IR|IR-07|Shiraz Shahid Dastghaib International Airport|29.539|52.590|2|large|1
OISY|YES|Yasuj|IR|IR-17|Yasuj Airport|30.702|51.543|4|medium|0
OITK|KHY|Khoy|IR|IR-04|Khoy Airport|38.428|44.974|4|small|0
OITL|ADU|Ardabil|IR|IR-24|Ardabil Airport|38.326|48.424|5|medium|1
OITM|ACP|Maragheh|IR|IR-03|Sahand Airport|37.348|46.128|4|small|0
OITP|PFQ|Parsabad|IR|IR-24|Parsabad-Moghan Airport|39.604|47.882|3|small|1
OITR|OMH|Urmia|IR|IR-04|Urmia Airport|37.668|45.069|3|medium|1
OITS||Saghez|IR|IR-12|Saghez Airport|36.211|46.313|9|small|0
OITT|TBZ|Tabriz|IR|IR-03|Tabriz International Airport|38.134|46.235|2|large|1
OITU|IMQ|Showt|IR|IR-04|Maku National Airport|39.191|44.929|4|medium|0
OITZ|JWN|Zanjan|IR|IR-19|Zanjan Airport|36.774|48.359|3|medium|0
OIYY|AZD|Yazd|IR|IR-21|Shahid Sadooghi Airport|31.905|54.277|3|medium|1
OIZB|ACZ|Zabol|IR|IR-11|Zabol Airport|31.098|61.544|3|medium|0
OIZC|ZBR|Konarak|IR|IR-11|Chabahar Konarak International Airport|25.443|60.382|1|medium|1
OIZH|ZAH|Zahedan|IR|IR-11|Zahedan International Airport|29.476|60.906|2|large|1
OIZI|IHR|Iranshahr|IR|IR-11|Iranshahr Airport|27.236|60.720|3|medium|0
OIZJ|JSK|Bandar-e-Jask|IR|IR-22|Jask Airport|25.655|57.802|3|small|1
OJAI|AMM|Amman|JO|JO-AM|Queen Alia International Airport|31.723|35.993|3|large|1
OJAM|ADJ|Amman|JO|JO-AM|Marka International (Amman Civil) Airport|31.973|35.992|5|large|1
OJAQ|AQJ|Aqaba|JO|JO-AQ|King Hussein International Airport|29.612|35.018|2|large|1
OJHR|||JO|JO-MA|H4 Air Base|32.539|38.195|9|small|0
OJMF|OMF|Mafraq|JO|JO-MA|King Hussein Air College|32.356|36.259|9|small|0
OKAS||Al Damaikhi|KW|KW-JA|Ali Al Salem Air Base|29.347|47.520|4|medium|0
OKKK|KWI|Kuwait City|KW|KW-FA|Kuwait International Airport|29.224|47.970|1|large|1
OLBA|BEY|Beirut|LB|LB-JL|Beirut Rafic Hariri International Airport|33.820|35.487|3|large|1
OMAA|AUH|Abu Dhabi|AE|AE-AZ|Zayed International Airport|24.441|54.649|0|large|1
OMAB|||AE|AE-AZ|Buhasa Airport|23.600|53.379|9|small|0
OMAD|AZI|Abu Dhabi|AE|AE-AZ|Al Bateen Executive Airport|24.427|54.460|6|large|0
OMAH||Al Shuweihat|AE|AE-AZ|Al Hamra Auxiliary Airport|24.074|52.464|6|small|0
OMAJ||Jebel Dhanna|AE|AE-AZ|Jebel Dhanna Airport|24.188|52.614|3|small|0
OMAL|AAN|Al Ain|AE|AE-AZ|Al Ain International Airport|24.262|55.609|3|large|1
OMAM|DHF||AE|AE-AZ|Al Dhafra Air Base|24.248|54.548|6|medium|0
OMDB|DXB|Dubai|AE|AE-DU|Dubai International Airport|25.250|55.371|3|large|1
OMDL|ZDY|Delma Island|AE|AE-AZ|Delma Airport|24.510|52.335|5|small|1
OMDM|NHD|Dubai|AE|AE-DU|Al Minhad Air Base|25.027|55.366|6|medium|0
OMDW|DWC|Dubai(Jebel Ali)|AE|AE-DU|Al Maktoum International Airport|24.896|55.162|5|large|1
OMFJ|FJR|Fujairah|AE|AE-FU|Fujairah International Airport|25.108|56.328|3|large|1
OMRK|RKT|Ras Al Khaimah|AE|AE-RK|Ras Al Khaimah International Airport|25.614|55.939|4|large|1
OMSJ|SHJ|Sharjah|AE|AE-SH|Sharjah International Airport|25.329|55.517|5|large|1
OMSN||Sir Abu Nu'ayr|AE|AE-SH|Sir Abu Nu'ayr Airport|25.217|54.233|4|small|0
OOAD|AOM|Adam|OM|OM-DA|Adam Airport|22.492|57.384|3|small|0
OOBR|RMB|Buraimi|OM|OM-BU|Buraimi Airport|24.242|55.784|9|small|0
OODQ|DQM|Duqm|OM|OM-WU|Duqm International Airport|19.502|57.634|2|large|1
OOFD|FAU|Fahud|OM|OM-ZA|Fahud Airport|22.355|56.484|9|small|0
OOKB|KHS|Khasab|OM|OM-MU|Khasab Airport|26.171|56.241|3|medium|1
OOMA|MSH|Masirah|OM|OM-SH|RAFO Masirah|20.675|58.890|9|medium|0
OOMS|MCT|Muscat/Seeb|OM|OM-MA|Muscat International Airport|23.600|58.285|2|large|1
OOSA|SLL|Salalah|OM|OM-ZU|Salalah International Airport|17.039|54.091|0|large|1
OOSH|OHS|Suhar|OM|OM-BS|Suhar International Airport|24.386|56.625|3|medium|1
OOSQ||Saiq|OM|OM-DA|Saiq Airport|23.076|57.643|9|small|0
OOTH|TTH|Thumrait|OM|OM-ZU|Thumrait Air Base|17.666|54.025|9|medium|0
OPDI|DSK|Dera Ismael Khan|PK|PK-KP|Dera Ismael Khan Airport [IN-ACTIVE]|31.909|70.897|9|medium|0
OPFA|LYP|Faisalabad|PK|PK-PB|Faisalabad International Airport|31.365|72.995|3|large|1
OPGD|GWD|Gwadar|PK|PK-BA|Gwadar International Airport (Old)|25.233|62.329|3|small|0
OPGW|GWD|Gurandani|PK|PK-BA|New Gwadar International Airport|25.297|62.499|6|large|1
OPIS|ISB|Attock|PK|PK-PB|Islamabad International Airport|33.549|72.826|0|large|1
OPJA|JAG|Jacobabad|PK|PK-SD|Shahbaz Air Base|28.284|68.450|9|medium|0
OPKC|KHI|Karachi|PK|PK-SD|Jinnah International Airport|24.907|67.161|0|large|1
OPKD|HDD|Hyderabad|PK|PK-SD|Hyderabad Airport|25.318|68.366|9|small|1
OPLA|LHE|Lahore|PK|PK-PB|Allama Iqbal International Airport|31.522|74.404|2|large|1
OPMI|MWD|Mianwali|PK|PK-PB|Mianwali Air Base|32.563|71.571|9|medium|0
OPMT|MUX|Multan|PK|PK-PB|Multan International Airport|30.203|71.419|1|large|1
OPNH|WNS|Nawabashah|PK|PK-SD|Shaheed Benazirabad Airport|26.219|68.390|3|medium|1
OPPG|PJG|Panjgur|PK|PK-BA|Panjgur Airport|26.954|64.132|9|medium|0
OPPS|PEW|Peshawar|PK|PK-KP|Bacha Khan International Airport|33.994|71.515|3|large|1
OPQT|UET|Quetta|PK|PK-BA|Quetta International Airport|30.251|66.938|9|large|1
OPRN||Rawalpindi|PK|PK-PB|PAF Base Nur Khan (Benazir Bhutto International Airport)|33.617|73.099|7|medium|0
OPRS||Risalpur|PK|PK-KP|Risalpur Air Base|34.081|71.973|9|medium|0
OPSB|SBQ|Sibi|PK|PK-BA|Sibi Airport|29.571|67.848|9|small|0
OPSK|SKZ|Sukkur|PK|PK-SD|Begum Nusrat Bhutto International Airport Sukkur|27.722|68.792|2|medium|1
OPSR|SGI|Sargodha|PK|PK-PB|Mushaf Air Base|32.049|72.665|9|medium|0
OPST|SKT|Sialkot|PK|PK-PB|Sialkot International Airport|32.536|74.365|4|large|1
ORAA|IQA|Hīt|IQ|IQ-AN|Al Asad Air Base|33.786|42.441|3|medium|0
ORBB|BMN|Bamarni|IQ|IQ-DA|Bamarni Airport|37.099|43.267|9|small|0
ORBD||Al Bakr|IQ|IQ-SD|Balad Southeast Airport / Joint Base Balad|33.940|44.362|4|medium|0
ORBI|BGW|Baghdad|IQ|IQ-BG|Baghdad International Airport / New Al Muthana Air Base|33.263|44.235|0|large|1
ORBM|OSM|Mosul|IQ|IQ-NI|Mosul International Airport|36.306|43.147|4|large|0
ORER|EBL|Arbil|IQ|IQ-AR|Erbil International Airport|36.236|43.947|2|large|1
ORKK|KIK|Kirkuk|IQ|IQ-TS|Kirkuk International Airport|35.470|44.349|4|large|1
ORMM|BSR|Basra|IQ|IQ-BA|Basra International Airport|30.549|47.662|3|large|1
ORNI|NJF|Najaf|IQ|IQ-NA|Al Najaf International Airport|31.991|44.405|3|large|1
ORQW|RQW|Qayyarah|IQ|IQ-NI|Qayyarah West Airport|35.767|43.125|4|medium|0
ORSH||Tikrit|IQ|IQ-SD|Al Sahra Army Air Field|34.673|43.543|3|medium|0
ORSJ|ISU|Sulaymaniyah|IQ|IQ-SW|Jalal Talabani International Airport|35.560|45.315|6|medium|1
ORTL|XNH|Nasiriyah|IQ|IQ-DQ|Ali Air Base|30.936|46.090|3|medium|0
OSAP|ALP|Aleppo|SY|SY-HL|Aleppo International Airport|36.181|37.227|3|large|1
OSDI|DAM|Damascus|SY|SY-DI|Damascus International Airport|33.411|36.516|2|large|1
OSDZ|DEZ|Deir ez-Zor|SY|SY-DY|Deir ez-Zor Airport|35.285|40.176|2|medium|0
OSKL|KAC|Qamishli|SY|SY-HA|Qamishli International Airport|37.021|41.191|2|medium|1
OSLK|LTK|Latakia|SY|SY-LA|Latakia International Airport|35.401|35.949|3|medium|0
OSPR|PMS|Tadmur|SY|SY-HI|Palmyra Airport|34.557|38.317|9|medium|0
OTBD|DIA|Doha|QA|QA-DA|Doha International Airport|25.259|51.566|7|medium|0
OTBH|XJD|Ar Rayyan|QA|QA-RA|Al Udeid Air Base|25.117|51.315|5|medium|0
OTHH|DOH|Doha|QA|QA-DA|Hamad International Airport|25.273|51.608|3|large|1
OYAA|ADE|Aden|YE|YE-AD|Aden International Airport|12.830|45.030|0|large|1
OYAT|AXK|Ataq|YE|YE-SH|Ataq Airport|14.551|46.826|3|medium|0
OYGD|AAY|Al Ghaydah|YE|YE-MR|Al Ghaydah International Airport|16.193|52.174|3|medium|1
OYHD|HOD|Hodeida|YE|YE-HU|Hodeida International Airport|14.752|42.976|3|medium|0
OYMB|MYN|Marib|YE|YE-MA|Marib Airport|15.469|45.327|3|small|0
OYRN|RIY|Mukalla(Riyan)|YE|YE-HD|Riyan International Airport|14.662|49.375|3|large|1
OYSH|SYE|Sa'dah|YE|YE-SD|Sadah Airport|16.968|43.728|4|small|0
OYSN|SAH|Sanaa|YE|YE-SA|Sanaa International Airport|15.476|44.220|3|large|1
OYSQ|SCT|Mori|YE|YE-SU|Socotra Airport|12.632|53.906|2|medium|1
OYSY|GXF|Seiyun|YE|YE-HD|Seiyun Hadhramaut International Airport|15.966|48.788|3|large|1
OYTZ|TAI|Taiz|YE|YE-TA|Taiz International Airport|13.686|44.139|3|medium|1
OYZM||Al-Hazm|YE|YE-JA|Al-Hazm Airport|16.207|44.790|9|small|0
PAAD||Deadhorse|US|US-AK|Point Thomson Airstrip|70.136|-146.290|4|small|0
PAAK|AKB|Atka|US|US-AK|Atka Airport|52.220|-174.206|0|small|1
PAAP|PTD|Port Alexander|US|US-AK|Port Alexander Seaplane Base|56.247|-134.648|4|seaplane_base|1
PAAQ|PAQ|Palmer|US|US-AK|Warren "Bud" Woods Palmer Municipal Airport|61.595|-149.089|5|medium|0
PABA|BTI|Barter Island|US|US-AK|Barter Island Long Range Radar Station Airport|70.134|-143.582|1|medium|1
PABE|BET|Bethel|US|US-AK|Bethel Airport|60.780|-161.838|1|medium|1
PABI|BIG|Delta Junction Ft Greely|US|US-AK|Allen Army Airfield|63.994|-145.722|2|medium|0
PABL|BKC|Buckland|US|US-AK|Buckland Airport|65.982|-161.149|3|small|1
PABN||Nabesna|US|US-AK|Devils Mountain Lodge Airport|62.400|-142.995|5|small|0
PABR|BRW|Utqiaġvik|US|US-AK|Wiley Post Will Rogers Memorial Airport|71.285|-156.766|0|medium|1
PABT|BTT|Bettles|US|US-AK|Bettles Airport|66.914|-151.529|2|small|1
PABV||Birchwood|US|US-AK|Birchwood Airport|61.416|-149.507|5|medium|0
PACD|CDB|Cold Bay|US|US-AK|Cold Bay Airport|55.208|-162.725|1|medium|1
PACE|CEM|Central|US|US-AK|Central Airport|65.574|-144.781|4|small|1
PACI|CIK|Chalkyitsik|US|US-AK|Chalkyitsik Airport|66.645|-143.740|6|small|1
PACM|SCM|Scammon Bay|US|US-AK|Scammon Bay Airport|61.845|-165.575|5|small|1
PACR|IRC|Circle|US|US-AK|Circle City (New) Airport|65.828|-144.076|9|small|1
PACV|CDV|Cordova|US|US-AK|Merle K (Mudhole) Smith Airport|60.492|-145.478|3|medium|1
PACX|CXF|Coldfoot|US|US-AK|Coldfoot Airport|67.252|-150.204|5|small|0
PACZ|CZF|Cape Romanzof|US|US-AK|Cape Romanzof LRRS Airport|61.780|-166.039|6|medium|0
PADE|DRG|Deering|US|US-AK|Deering Airport|66.069|-162.767|3|medium|1
PADG|RDB|Red Dog|US|US-AK|Red Dog Airport|68.032|-162.899|4|small|0
PADK|ADK|Adak|US|US-AK|Adak Airport|51.884|-176.643|3|medium|1
PADL|DLG|Dillingham|US|US-AK|Dillingham Airport|59.045|-158.505|6|medium|1
PADM|MLL|Marshall|US|US-AK|Marshall Don Hunter Sr Airport|61.864|-162.026|5|small|1
PADQ|ADQ|Kodiak|US|US-AK|Kodiak Airport|57.750|-152.494|2|medium|1
PADU|DUT|Unalaska|US|US-AK|Tom Madsen (Dutch Harbor) Airport|53.899|-166.545|0|medium|1
PAED|EDF|Anchorage|US|US-AK|Elmendorf Air Force Base|61.252|-149.807|5|medium|0
PAEG|EAA|Eagle|US|US-AK|Eagle Airport|64.778|-141.150|2|small|1
PAEH|EHM|Cape Newenham|US|US-AK|Cape Newenham LRRS Airport|58.646|-162.063|4|medium|0
PAEI|EIL|Fairbanks|US|US-AK|Eielson Air Force Base|64.666|-147.102|4|medium|0
PAEL|ELV|Elfin Cove|US|US-AK|Elfin Cove Seaplane Base|58.195|-136.347|6|seaplane_base|1
PAEM|EMK|Emmonak|US|US-AK|Emmonak Airport|62.786|-164.491|3|medium|1
PAEN|ENA|Kenai|US|US-AK|Kenai Municipal Airport|60.571|-151.245|3|medium|1
PAFA|FAI|Fairbanks|US|US-AK|Fairbanks International Airport|64.815|-147.856|0|medium|1
PAFB|FBK|Fairbanks|US|US-AK|Ladd Army Airfield|64.838|-147.614|5|medium|0
PAFE||Kake|US|US-AK|Kake Airport|56.961|-133.910|3|medium|0
PAFK||Farewell Lake|US|US-AK|Farewell Lake Seaplane Base|62.542|-153.623|4|seaplane_base|0
PAFM|ABL|Ambler|US|US-AK|Ambler Airport|67.106|-157.855|1|medium|1
PAFR|FRN|Fort Richardson|US|US-AK|Bryant Army Airfield|61.266|-149.653|7|small|0
PAFS|NIB|Nikolai|US|US-AK|Nikolai Airport|63.018|-154.360|5|small|1
PAGA|GAL|Galena|US|US-AK|Edward G. Pitka Sr Airport|64.736|-156.937|1|medium|1
PAGB|GBH|Galbraith Lake|US|US-AK|Galbraith Lake Airport|68.480|-149.490|4|small|0
PAGH|SHG|Shungnak|US|US-AK|Shungnak Airport|66.888|-157.162|5|small|1
PAGK|GKN|Gulkana|US|US-AK|Gulkana Airport|62.156|-145.455|1|medium|1
PAGL|GLV|Golovin|US|US-AK|Golovin Airport|64.550|-163.007|4|small|1
PAGM|GAM|Gambell|US|US-AK|Gambell Airport|63.768|-171.733|1|medium|1
PAGN|AGN|Angoon|US|US-AK|Angoon Seaplane Base|57.497|-134.567|3|seaplane_base|1
PAGS|GST|Gustavus|US|US-AK|Gustavus Airport|58.425|-135.707|3|medium|1
PAGX|KGX|Grayling|US|US-AK|Grayling Airport|62.895|-160.066|6|small|1
PAGY|SGY|Skagway|US|US-AK|Skagway Airport|59.460|-135.317|2|small|1
PAHC|HCR|Holy Cross|US|US-AK|Holy Cross Airport|62.188|-159.775|4|medium|1
PAHL|HSL|Huslia|US|US-AK|Huslia Airport|65.698|-156.351|2|medium|1
PAHN|HNS|Haines|US|US-AK|Haines Airport|59.244|-135.524|5|medium|1
PAHO|HOM|Homer|US|US-AK|Homer Airport|59.644|-151.479|2|medium|1
PAHP|HPB|Hooper Bay|US|US-AK|Hooper Bay Airport|61.524|-166.147|2|small|1
PAHV||Healy|US|US-AK|Healy River Airport|63.867|-148.969|9|small|0
PAHX|SHX|Shageluk|US|US-AK|Shageluk Airport|62.692|-159.569|6|small|0
PAHY|HYG|Hydaburg|US|US-AK|Hydaburg Seaplane Base|55.205|-132.830|3|seaplane_base|1
PAIG|IGG|Igiugig|US|US-AK|Igiugig Airport|59.324|-155.902|4|small|1
PAII|EGX|Egegik|US|US-AK|Egegik Airport|58.184|-157.375|5|medium|1
PAIK|IAN|Kiana|US|US-AK|Bob Baker Memorial Airport|66.976|-160.439|5|medium|1
PAIL|ILI|Iliamna|US|US-AK|Iliamna Airport|59.754|-154.911|3|medium|1
PAIM|UTO|Utopia Creek|US|US-AK|Indian Mountain LRRS Airport|65.993|-153.704|3|medium|1
PAIN|MCL|Denali Park|US|US-AK|Denali National Park Airport|63.732|-148.911|3|small|0
PAIW|WAA|Wales|US|US-AK|Wales Airport|65.623|-168.095|2|small|1
PAJC|KCG|Chignik|US|US-AK|Chignik Airport|56.312|-158.373|2|small|1
PAJN|JNU|Juneau|US|US-AK|Juneau International Airport|58.355|-134.574|0|medium|1
PAJZ|KGK|Koliganek|US|US-AK|Koliganek Airport|59.727|-157.259|2|small|1
PAKF|KFP|False Pass|US|US-AK|False Pass Airport|54.848|-163.407|5|small|1
PAKH|AKK|Akhiok|US|US-AK|Akhiok Airport|56.939|-154.183|3|small|1
PAKI|KPN|Kipnuk|US|US-AK|Kipnuk Airport|59.932|-164.028|2|small|1
PAKK|KKA|Koyuk|US|US-AK|Koyuk Alfred Adams Airport|64.939|-161.154|3|small|1
PAKN|AKN|King Salmon|US|US-AK|King Salmon Airport|58.678|-156.652|1|medium|1
PAKP|AKP|Anaktuvuk Pass|US|US-AK|Anaktuvuk Pass Airport|68.134|-151.743|1|medium|1
PAKT|KTN|Ketchikan|US|US-AK|Ketchikan International Airport|55.356|-131.714|2|medium|1
PAKU|UUK|Kuparuk|US|US-AK|Ugnu-Kuparuk Airport|70.331|-149.598|5|small|0
PAKV|KAL|Kaltag|US|US-AK|Kaltag Airport|64.319|-158.742|3|small|1
PAKW|KLW|Klawock|US|US-AK|Klawock Airport|55.579|-133.076|4|medium|1
PAKX||Port Alsworth|US|US-AK|Wilder/Natwick LLC Airport|60.199|-154.323|7|small|0
PALG|KLG|Kalskag|US|US-AK|Kalskag Airport|61.536|-160.341|6|small|1
PALH||Anchorage|US|US-AK|Lake Hood Seaplane Base|61.180|-149.972|6|seaplane_base|0
PALJ|PTA|Port Alsworth|US|US-AK|Port Alsworth Airport|60.202|-154.326|4|small|1
PALP||Nuiqsut|US|US-AK|Alpine Airstrip|70.344|-150.945|6|small|0
PALR|WCR|Chandalar Lake|US|US-AK|Chandalar Lake Airport|67.505|-148.483|9|small|0
PALU|LUR|Cape Lisburne|US|US-AK|Cape Lisburne LRRS Airport|68.875|-166.110|1|medium|1
PAMB|KMO|Manokotak|US|US-AK|Manokotak Airport|58.932|-158.902|4|small|1
PAMC|MCG|McGrath|US|US-AK|McGrath Airport|62.953|-155.606|1|medium|1
PAMD|MDO|Middleton Island|US|US-AK|Middleton Island Airport|59.450|-146.307|2|small|0
PAMH|LMA|Minchumina|US|US-AK|Minchumina Airport|63.886|-152.302|2|small|1
PAMK|SMK|St Michael|US|US-AK|St Michael Airport|63.490|-162.110|3|small|1
PAML|MLY|Manley Hot Springs|US|US-AK|Manley Hot Springs Airport|64.992|-150.644|4|small|1
PAMM|MTM|Metlakatla|US|US-AK|Metlakatla Seaplane Base|55.131|-131.578|7|seaplane_base|1
PAMO|MOU|Mountain Village|US|US-AK|Mountain Village Airport|62.095|-163.682|6|small|1
PAMR|MRI|Anchorage|US|US-AK|Merrill Field|61.213|-149.844|6|medium|1
PAMX|MXY|Mccarthy|US|US-AK|Mc Carthy Airport|61.437|-142.904|2|small|0
PAMY|MYU|Mekoryuk|US|US-AK|Mekoryuk Airport|60.372|-166.270|1|medium|1
PANA|WNA|Napakiak|US|US-AK|Napakiak Airport|60.690|-161.979|6|small|1
PANC|ANC|Anchorage|US|US-AK|Ted Stevens Anchorage International Airport|61.179|-149.993|0|large|1
PANI|ANI|Aniak|US|US-AK|Aniak Airport|61.582|-159.543|2|medium|1
PANN|ENN|Nenana|US|US-AK|Nenana Municipal Airport|64.549|-149.075|3|medium|0
PANO|NNL|Nondalton|US|US-AK|Nondalton Airport|59.980|-154.839|6|small|0
PANT|ANN|Metlakatla|US|US-AK|Annette Island Airport|55.038|-131.573|6|medium|0
PANU|NUL|Nulato|US|US-AK|Nulato Airport|64.729|-158.074|4|small|1
PANV|ANV|Anvik|US|US-AK|Anvik Airport|62.647|-160.191|2|medium|1
PANW|KNW|New Stuyahok|US|US-AK|New Stuyahok Airport|59.452|-157.374|5|small|1
PAOH|HNH|Hoonah|US|US-AK|Hoonah Airport|58.096|-135.410|5|small|1
PAOM|OME|Nome|US|US-AK|Nome Airport|64.512|-165.445|0|medium|1
PAOO|OOK|Toksook Bay|US|US-AK|Toksook Bay Airport|60.541|-165.087|4|small|1
PAOR|ORT|Northway|US|US-AK|Northway Airport|62.961|-141.929|1|medium|1
PAOT|OTZ|Kotzebue|US|US-AK|Ralph Wien Memorial Airport|66.885|-162.599|2|medium|1
PAOU|NLG|Nelson Lagoon|US|US-AK|Nelson Lagoon Airport|56.008|-161.160|3|small|1
PAPB|STG|St George|US|US-AK|St George Airport|56.577|-169.664|5|medium|1
PAPC|KPC|Port Clarence|US|US-AK|Port Clarence Coast Guard Station|65.254|-166.859|9|medium|0
PAPE|KPV|Perryville|US|US-AK|Perryville Airport|55.907|-159.161|3|small|1
PAPG|PSG|Petersburg|US|US-AK|Petersburg James A Johnson Airport|56.802|-132.945|5|medium|1
PAPH|PTH|Port Heiden|US|US-AK|Port Heiden Airport|56.958|-158.630|2|medium|1
PAPM|PTU|Platinum|US|US-AK|Platinum Airport|59.018|-161.828|5|medium|1
PAPN|PIP|Pilot Point|US|US-AK|Pilot Point Airport|57.580|-157.572|3|small|1
PAPO|PHO|Point Hope|US|US-AK|Point Hope Airport|68.349|-166.799|3|small|1
PAPR|PPC|Prospect Creek|US|US-AK|Prospect Creek Airport|66.814|-150.644|5|small|0
PAQH|KWN|Quinhagak|US|US-AK|Quinhagak Airport|59.755|-161.845|6|small|1
PAQT|NUI|Nuiqsut|US|US-AK|Nuiqsut Airport|70.210|-151.006|3|medium|1
PARC|ARC|Arctic Village|US|US-AK|Arctic Village Airport|68.115|-145.579|1|medium|1
PARS|RSH|Russian Mission|US|US-AK|Russian Mission Airport|61.775|-161.319|4|small|1
PARY|RBY|Ruby|US|US-AK|Ruby Airport|64.727|-155.470|3|medium|1
PASA|SVA|Savoonga|US|US-AK|Savoonga Airport|63.686|-170.493|5|medium|1
PASC|SCC|Deadhorse|US|US-AK|Deadhorse Airport|70.195|-148.465|1|medium|1
PASD|SDP|Sand Point|US|US-AK|Sand Point Airport|55.314|-160.522|3|medium|1
PASH|SHH|Shishmaref|US|US-AK|Shishmaref Airport|66.250|-166.089|2|small|1
PASI|SIT|Sitka|US|US-AK|Sitka Rocky Gutierrez Airport|57.047|-135.362|2|medium|1
PASK|WLK|Selawik|US|US-AK|Selawik Airport|66.600|-159.986|2|small|1
PASL|SLQ|Sleetmute|US|US-AK|Sleetmute Airport|61.700|-157.166|3|small|1
PASM|KSM|St Mary's|US|US-AK|St Mary's Airport|62.061|-163.302|2|small|1
PASN|SNP|St Paul Island|US|US-AK|St Paul Island Airport|57.166|-170.223|1|medium|1
PASO|SOV|Seldovia|US|US-AK|Seldovia Airport|59.443|-151.705|5|small|1
PASP|SMU|Sheep Mountain|US|US-AK|Sheep Mountain Airport|61.812|-147.507|9|small|0
PASV|SVW|Sparrevohn|US|US-AK|Sparrevohn LRRS Airport|61.097|-155.574|1|medium|0
PASW|SKW|Skwentna|US|US-AK|Skwentna Airport|61.965|-151.191|4|small|0
PASX|SXQ|Soldotna|US|US-AK|Soldotna Airport|60.475|-151.038|6|medium|0
PASY|SYA|Shemya|US|US-AK|Eareckson Air Station|52.712|174.114|0|medium|0
PATA|TAL|Tanana|US|US-AK|Ralph M Calhoun Memorial Airport|65.174|-152.109|1|small|1
PATC|TNC|Tin City|US|US-AK|Tin City Long Range Radar Station Airport|65.563|-167.922|6|small|1
PATE|TLA|Teller|US|US-AK|Teller Airport|65.240|-166.339|3|small|1
PATG|TOG|Togiak Village|US|US-AK|Togiak Airport|59.053|-160.397|2|small|1
PATK|TKA|Talkeetna|US|US-AK|Talkeetna Airport|62.320|-150.094|2|medium|0
PATL|TLJ|Takotna|US|US-AK|Tatalina LRRS Airport|62.894|-155.977|6|medium|0
PATQ|ATK|Atqasuk|US|US-AK|Atqasuk Edward Burnell Sr Memorial Airport|70.467|-157.436|2|medium|1
PATW||Cantwell|US|US-AK|Cantwell Airport|63.391|-148.956|9|small|0
PAUM|UMT|Umiat|US|US-AK|Umiat Airport|69.371|-152.136|4|small|0
PAUN|UNK|Unalakleet|US|US-AK|Unalakleet Airport|63.888|-160.799|1|medium|1
PAUO|WOW|Willow|US|US-AK|Willow Airport|61.754|-150.052|9|small|0
PAUT|KQA|Akutan|US|US-AK|Akutan Airport|54.145|-165.604|5|small|1
PAVA|VAK|Chevak|US|US-AK|Chevak Airport|61.541|-165.601|6|small|1
PAVC|KVC|King Cove|US|US-AK|King Cove Airport|55.116|-162.266|5|small|1
PAVD|VDZ|Valdez|US|US-AK|Valdez Pioneer Field|61.133|-146.247|2|medium|1
PAVE|VEE|Venetie|US|US-AK|Venetie Airport|67.009|-146.366|6|small|1
PAVL|KVL|Kivalina|US|US-AK|Kivalina Airport|67.735|-164.560|2|small|1
PAWD|SWD|Seward|US|US-AK|Seward Airport|60.130|-149.419|2|medium|0
PAWG|WRG|Wrangell|US|US-AK|Wrangell Airport|56.484|-132.370|2|medium|1
PAWI|AIN|Wainwright|US|US-AK|Wainwright Airport|70.638|-159.995|2|medium|1
PAWM|WMO|White Mountain|US|US-AK|White Mountain Airport|64.689|-163.413|6|small|1
PAWN|WTK|Noatak|US|US-AK|Noatak Airport|67.561|-162.980|3|small|1
PAWR||Whittier|US|US-AK|Whittier Airport|60.777|-148.720|9|small|0
PAWS|WWA|Wasilla|US|US-AK|Wasilla Airport|61.572|-149.540|3|medium|0
PAXK||Paxson|US|US-AK|Paxson Airport|63.026|-145.499|9|small|0
PAYA|YAK|Yakutat|US|US-AK|Yakutat Airport|59.509|-139.660|1|medium|1
PFAL|AET|Allakaket|US|US-AK|Allakaket Airport|66.552|-152.622|99|small|1
PFCB|NCN|Chenega|US|US-AK|Chenega Bay Airport|60.078|-147.995|3|small|1
PFCL|CLP|Clarks Point|US|US-AK|Clarks Point Airport|58.834|-158.529|6|small|1
PFEL|ELI|Elim|US|US-AK|Elim Airport|64.615|-162.272|5|small|1
PFKK|KNK|Kokhanok|US|US-AK|Kokhanok Airport|59.433|-154.802|6|small|1
PFKO|KOT|Kotlik|US|US-AK|Kotlik Airport|63.031|-163.533|3|small|1
PFKT|KTS|Brevig Mission|US|US-AK|Brevig Mission Airport|65.332|-166.468|6|small|1
PFKU|KYU|Koyukuk|US|US-AK|Koyukuk Airport|64.876|-157.727|6|small|1
PFKW|KWT|Kwethluk|US|US-AK|Kwethluk Airport|60.790|-161.444|6|small|1
PFNO|ORV|Noorvik|US|US-AK|Robert (Bob) Curtis Memorial Airport|66.818|-161.019|6|small|1
PFNU||Nuiqsut|US|US-AK|Oooguruk Island Heliport|70.495|-150.253|6|heliport|0
PFSH|SKK|Shaktoolik|US|US-AK|Shaktoolik Airport|64.371|-161.224|4|small|1
PFSV|SVS|Stevens Village|US|US-AK|Stevens Village Airport|66.017|-149.057|99|small|1
PFTO|TKJ|Tok|US|US-AK|Tok Junction Airport|63.329|-142.954|5|small|1
PFWS|WSN|South Naknek|US|US-AK|South Naknek Number 2 Airport|58.702|-157.005|6|small|1
PFYU|FYU|Fort Yukon|US|US-AK|Fort Yukon Airport|66.572|-145.250|2|medium|1
PFZK|KKI|Akiachak|US|US-AK|Akiachak Airport|60.914|-161.493|6|small|1
PGRO|ROP|Rota Island|MP|MP-U-A|Rota International Airport|14.173|145.241|4|large|1
PGSN|SPN|I Fadang, Saipan|MP|MP-U-A|Saipan International Airport|15.119|145.729|5|medium|1
PGUA|UAM|Yigo|GU|GU-U-A|Andersen Air Force Base|13.584|144.930|6|medium|0
PGUM|GUM|Hagåtña|GU|GU-U-A|Antonio B. Won Pat International Airport|13.485|144.797|1|large|1
PGWT|TIQ|Tinian Island|MP|MP-U-A|Francisco Manglona Borja / Tinian International Airport|14.999|145.619|2|medium|1
PHBK|BKH|Kekaha|US|US-HI|Barking Sands Airport|22.023|-159.785|5|medium|0
PHHI|HHI|Wahiawa|US|US-HI|Wheeler Army Airfield|21.482|-158.037|5|small|0
PHHN|HNM|Hana|US|US-HI|Hana Airport|20.796|-156.014|4|medium|1
PHIK||Honolulu|US|US-HI|Hickam Air Force Base|21.335|-157.948|9|medium|0
PHJH|JHM|Lahaina|US|US-HI|Kapalua Airport|20.963|-156.673|6|medium|1
PHJR|JRF|Kapolei|US|US-HI|Kalaeloa Airport|21.307|-158.070|5|medium|0
PHKO|KOA|Kailua-Kona|US|US-HI|Ellison Onizuka Kona International Airport at Keāhole|19.739|-156.046|4|large|1
PHLI|LIH|Lihue, Kauai|US|US-HI|Lihue Airport|21.974|-159.337|3|large|1
PHMK|MKK|Kaunakakai|US|US-HI|Molokai Airport|21.153|-157.096|4|medium|1
PHNG|NGF|Kaneohe|US|US-HI|Kaneohe Bay MCAS (Marion E. Carl Field) Airport|21.451|-157.768|5|medium|0
PHNL|HNL|Honolulu, Oahu|US|US-HI|Daniel K. Inouye International Airport|21.318|-157.926|0|large|1
PHNY|LNY|Lanai City|US|US-HI|Lanai Airport|20.786|-156.951|5|medium|1
PHOG|OGG|Kahului|US|US-HI|Kahului International Airport|20.896|-156.432|3|large|1
PHSF|BSF|Waimea (Kamuela)|US|US-HI|Bradshaw Army Airfield|19.760|-155.554|6|small|0
PHTO|ITO|Hilo|US|US-HI|Hilo International Airport|19.721|-155.045|2|medium|1
PKMJ|MAJ|Majuro Atoll|MH|MH-MAJ|Marshall Islands International Airport|7.065|171.272|6|large|1
PKWA|KWA|Kwajalein|MH|MH-KWA|Bucholz Army Air Field|8.720|167.732|0|medium|1
PLCH|CXI|Kiritimati|KI|KI-L|Cassidy International Airport|1.986|-157.350|0|large|1
PLFA|TNV|Tabuaeran Island|KI|KI-L|Tabuaeran Island Airport|3.899|-159.389|9|small|0
PMDY|MDY|Sand Island|UM|UM-71|Henderson Field|28.202|-177.381|0|medium|0
POKA|TNK|Tununak|US|US-AK|Tununak Airport|60.570|-165.247|6|small|1
POLI||Oliktok Point|US|US-AK|Oliktok Point Long Range Radar Station Airport|70.495|-149.887|9|small|0
PPIT|NUP|Nunapitchuk|US|US-AK|Nunapitchuk Airport|60.906|-162.440|5|small|1
PPIZ|PIZ|Point Lay|US|US-AK|Point Lay LRRS Airport|69.733|-163.005|2|medium|1
PPNU||Nuiqsut|US|US-AK|Otp Heliport|70.414|-150.019|6|heliport|0
PTKK|TKK|Weno Island|FM|FM-TRK|Chuuk International Airport|7.462|151.843|0|large|1
PTPN|PNI|Pohnpei Island|FM|FM-PNI|Pohnpei International Airport|6.985|158.210|6|medium|1
PTRO|ROR|Babelthuap Island|PW|PW-004|Roman Tmetuchl International Airport|7.367|134.544|1|large|1
PTSA|KSA|Okat|FM|FM-KSA|Kosrae International Airport|5.357|162.958|1|large|1
PTYA|YAP|Yap Island|FM|FM-YAP|Yap International Airport|9.499|138.083|0|large|1
PWAK|AWK|Wake Island|UM|UM-79|Wake Island Airfield|19.282|166.637|1|medium|1
RCAY||Kaohsiung (Gangshan)|TW|TW-KHH|Gangshan Air Force Base|22.782|120.263|9|medium|0
RCBS|KNH|Shang-I|TW|TW-X-KM|Kinmen Airport|24.428|118.359|9|medium|1
RCDC||Pingtung|TW|TW-PIF|Pingtung Air Force Base|22.673|120.462|9|medium|0
RCFG|LZN|Matsu (Nangan)|TW|TW-LIE|Matsu Nangan Airport|26.160|119.958|9|medium|1
RCFN|TTT|Taitung City|TW|TW-TTT|Taitung Airport|22.755|121.102|4|medium|1
RCKH|KHH|Kaohsiung (Xiaogang)|TW|TW-KHH|Kaohsiung International Airport|22.577|120.350|2|large|1
RCKU|CYI|Shuishang|TW|TW-CYQ|Chiayi Airport|23.463|120.391|9|medium|1
RCKW|HCN|Hengchun|TW|TW-PIF|Hengchun Airport|22.041|120.730|9|medium|0
RCLM|DSX|Kaohsiung (Cijin - Pratas Island)|TW|TW-KHH|Dongsha Island (Pratas Island) Airport|20.707|116.721|9|small|0
RCLY|KYD|Orchid Island|TW|TW-TTT|Lanyu Airport|22.027|121.535|9|medium|1
RCMQ|RMQ|Taichung (Qingshui)|TW|TW-TXG|Taichung International Airport / Ching Chuang Kang Air Base|24.265|120.621|3|large|1
RCNN|TNN|Tainan (Rende)|TW|TW-TNN|Tainan International Airport / Tainan Air Base|22.950|120.206|5|large|1
RCNO||Wang'an|TW|TW-PEN|Dongji Heliport|23.258|119.668|9|heliport|0
RCPO|HSZ|Hsinchu City|TW|TW-HSZ|Hsinchu Air Base|24.818|120.939|9|medium|0
RCQC|MZG|Huxi|TW|TW-PEN|Penghu Magong Airport|23.569|119.628|9|large|1
RCQS||Taitung City|TW|TW-TTT|Chihhang Air Base|22.793|121.182|9|medium|0
RCSQ||Pingtung|TW|TW-PIF|Pingtung Air Force Base North|22.700|120.482|9|medium|1
RCSS|TSA|Taipei (Songshan)|TW|TW-TPE|Taipei Songshan International Airport|25.067|121.553|5|large|1
RCTP|TPE|Taoyuan|TW|TW-TAO|Taiwan Taoyuan International Airport|25.078|121.233|2|large|1
RCYU|HUN|Hualien City|TW|TW-HUA|Hualien Chiashan Airport|24.023|121.618|9|large|1
RJAA|NRT|Narita|JP|JP-12|Narita International Airport|35.769|140.389|4|large|1
RJAF|MMJ|Matsumoto|JP|JP-20|Shinshu-Matsumoto Airport|36.167|137.923|3|medium|1
RJAH|IBR|Omitama|JP|JP-08|Ibaraki Airport|36.181|140.414|5|large|1
RJAK||Tsuchiura|JP|JP-08|JGSDF Kasumigaura Airfield|36.035|140.193|6|small|0
RJAM|MUS|Ogasawara|JP|JP-13|JMSDF Minami Torishima Air Base|24.290|153.979|9|small|0
RJAO||Ogasawara|JP|JP-13|JMSDF Chichijima Airfield|27.090|142.192|9|seaplane_base|0
RJAT||Gotenba|JP|JP-22|JGSDF Camp Fuji Heliport / Fuji Army Heliport|35.317|138.872|5|heliport|0
RJAW|IWO|Ogasawara|JP|JP-13|Ioto (Iwo Jima) Airbase|24.784|141.323|0|medium|0
RJBB|KIX|Osaka|JP|JP-27|Kansai International Airport|34.427|135.244|4|large|1
RJBD|SHM|Shirahama|JP|JP-30|Nanki Shirahama Airport|33.662|135.364|3|medium|1
RJBE|UKB|Kobe|JP|JP-28|Kobe Airport|34.633|135.224|6|large|1
RJBH|HIW|Hiroshima|JP|JP-34|Hiroshima Heliport|34.371|132.418|5|heliport|0
RJBT|TJH|Toyooka|JP|JP-28|Konotori Tajima Airport|35.513|134.787|4|medium|1
RJCA||Asahikawa|JP|JP-01|JGSDF Camp Asahikawa Airfield|43.795|142.365|6|small|0
RJCB|OBO|Obihiro|JP|JP-01|Tokachi-Obihiro Airport|42.733|143.217|3|medium|1
RJCC|CTS|Sapporo|JP|JP-01|New Chitose Airport|42.775|141.690|1|large|1
RJCH|HKD|Hakodate|JP|JP-01|Hakodate Airport|41.770|140.822|3|large|1
RJCJ||Chitose|JP|JP-01|JASDF Chitose Air Base|42.794|141.666|9|medium|0
RJCK|KUH|Kushiro|JP|JP-01|Kushiro Airport|43.041|144.193|4|medium|1
RJCM|MMB|Ōzora|JP|JP-01|Memanbetsu Airport|43.881|144.164|2|medium|1
RJCN|SHB|Nakashibetsu|JP|JP-01|Nakashibetsu Airport|43.577|144.960|5|medium|1
RJCO|OKD|Sapporo|JP|JP-01|Sapporo Okadama Airport|43.117|141.381|5|medium|1
RJCR|RBJ|Rebun|JP|JP-01|Rebun Airport|45.455|141.039|9|small|0
RJCS||Betsukai|JP|JP-01|JASDF Kenebetsu Airfield|43.425|144.741|9|medium|0
RJCT||Obihiro|JP|JP-01|Tokachi Airport|42.890|143.158|7|medium|0
RJCW|WKJ|Wakkanai|JP|JP-01|Wakkanai Airport|45.404|141.801|3|medium|1
RJCY||Yakumo|JP|JP-01|JASDF Yakumo Airbase|42.246|140.266|9|small|0
RJDB|IKI|Iki|JP|JP-42|Iki Airport|33.749|129.785|4|medium|1
RJDC|UBJ|Ube|JP|JP-35|Yamaguchi Ube Airport|33.930|131.279|3|medium|1
RJDK||Shinkamigoto|JP|JP-42|Kamigoto Airport|33.014|129.192|4|small|0
RJDM||Yoshinogari|JP|JP-41|JGSDF Metabaru Airfield|33.325|130.414|5|small|0
RJDO||Ojika|JP|JP-42|Ojika Airport|33.191|129.090|9|small|0
RJDT|TSJ|Tsushima|JP|JP-42|Tsushima Airport|34.285|129.331|3|medium|1
RJEB|MBE|Monbetsu|JP|JP-01|Monbetsu Airport|44.304|143.404|5|medium|1
RJEC|AKJ|Higashikagura|JP|JP-01|Asahikawa Airport|43.671|142.447|3|medium|1
RJEO|OIR|Okushiri Island|JP|JP-01|Okushiri Airport|42.072|139.433|9|medium|1
RJER|RIS|Rishiri|JP|JP-01|Rishiri Airport|45.242|141.186|9|medium|1
RJFA||Ashiya|JP|JP-40|JASDF Ashiya Air Base|33.883|130.653|9|medium|0
RJFC|KUM|Yakushima|JP|JP-46|Yakushima Airport|30.386|130.659|5|medium|1
RJFE|FUJ|Goto|JP|JP-42|Fukue Airport|32.666|128.833|3|medium|1
RJFF|FUK|Fukuoka|JP|JP-40|Fukuoka Airport|33.586|130.451|3|large|1
RJFG|TNE|Tanegashima|JP|JP-46|New Tanegashima Airport|30.605|130.991|3|medium|1
RJFK|KOJ|Kagoshima|JP|JP-46|Kagoshima Airport|31.803|130.719|4|large|1
RJFM|KMI|Miyazaki|JP|JP-45|Miyazaki Airport|31.877|131.449|1|large|1
RJFN||Shintomi|JP|JP-45|JASDF Nyūtabaru Air Base|32.084|131.451|9|small|0
RJFO|OIT|Oita|JP|JP-44|Oita Airport|33.479|131.737|3|medium|1
RJFR|KKJ|Kitakyushu|JP|JP-40|Kitakyushu Airport|33.846|131.035|5|large|1
RJFS|HSG|Saga|JP|JP-41|Kyushu Saga International Airport|33.150|130.302|6|large|1
RJFT|KMJ|Kumamoto|JP|JP-43|Kumamoto Airport|32.837|130.855|3|large|1
RJFU|NGS|Nagasaki|JP|JP-42|Nagasaki Airport|32.917|129.914|2|large|1
RJFY||Kanoya|JP|JP-46|JMSDF Kanoya Air Base|31.367|130.839|4|medium|0
RJFZ||Tsuiki|JP|JP-40|JASDF Tsuiki Air Base|33.685|131.040|9|medium|0
RJGG|NGO|Tokoname|JP|JP-23|Chubu Centrair International Airport|34.858|136.805|2|large|1
RJKA|ASJ|Amami|JP|JP-46|Amami Airport|28.431|129.713|1|medium|1
RJKB|OKE|Wadomari|JP|JP-46|Okinoerabu Airport|27.432|128.706|3|medium|1
RJKI|KKX|Kikai|JP|JP-46|Kikai Airport|28.321|129.928|5|medium|1
RJKN|TKN|Amagi|JP|JP-46|Tokunoshima Airport|27.836|128.881|4|medium|1
RJNF|FKJ|Fukui|JP|JP-18|Fukui Airport|36.143|136.224|5|medium|0
RJNG|QGU|Gifu|JP|JP-21|Gifu Airport|35.394|136.870|4|medium|0
RJNH||Hamamatsu|JP|JP-22|JASDF Hamamatsu Air Base|34.750|137.703|9|medium|0
RJNK|KMQ|Kanazawa|JP|JP-17|Komatsu Airport / JASDF Komatsu Air Base|36.393|136.407|3|large|1
RJNO|OKI|Okinoshima|JP|JP-32|Oki Global Geopark Airport|36.178|133.324|9|medium|1
RJNS|FSZ|Makinohara / Shimada|JP|JP-22|Mount Fuji Shizuoka Airport|34.795|138.191|3|large|1
RJNT|TOY|Toyama|JP|JP-16|Toyama Kitokito Airport|36.648|137.187|4|medium|1
RJNW|NTQ|Wajima|JP|JP-17|Noto Satoyama Airport|37.293|136.962|3|medium|1
RJNY||Yaizu|JP|JP-22|JASDF Shizuhama Air Base|34.813|138.298|7|medium|0
RJOA|HIJ|Hiroshima|JP|JP-34|Hiroshima Airport|34.436|132.919|1|large|1
RJOB|OKJ|Okayama|JP|JP-33|Okayama Momotaro Airport|34.757|133.855|3|large|1
RJOC|IZO|Izumo|JP|JP-32|Izumo Enmusubi Airport|35.414|132.890|5|medium|1
RJOE||Ise|JP|JP-24|JGSDF Akeno Airfield|34.533|136.672|5|small|0
RJOF||Hofu|JP|JP-35|JASDF Hofu Airfield|34.035|131.549|6|medium|0
RJOH|YGJ|Yonago|JP|JP-31|Yonago Kitaro Airport / JASDF Miho Air Base|35.492|133.236|3|medium|1
RJOI|IWK|Iwakuni|JP|JP-35|Iwakuni Kintaikyo Airport|34.146|132.247|4|medium|1
RJOK|KCZ|Nankoku|JP|JP-39|Kochi Ryoma Airport|33.545|133.670|3|large|1
RJOM|MYJ|Matsuyama|JP|JP-38|Matsuyama Airport|33.827|132.700|3|large|1
RJOO|ITM|Osaka|JP|JP-27|Osaka Itami International Airport|34.781|135.441|3|large|1
RJOP||Komatsushima|JP|JP-36|JMSDF Komatsushima Heliport|34.005|134.626|4|heliport|0
RJOR|TTJ|Tottori|JP|JP-31|Tottori Sand Dunes Conan Airport|35.530|134.165|4|medium|1
RJOS|TKS|Tokushima|JP|JP-36|Tokushima Awaodori Airport / JMSDF Tokushima Air Base|34.133|134.608|6|large|1
RJOT|TAK|Takamatsu|JP|JP-37|Takamatsu Airport|34.215|134.015|4|large|1
RJOW|IWJ|Masuda|JP|JP-32|Iwami Airport|34.676|131.790|3|medium|1
RJOY||Yao|JP|JP-27|Yao Airport|34.596|135.603|5|medium|0
RJOZ||Shimonoseki|JP|JP-35|Ozuki Airfield|34.045|131.052|6|small|0
RJSA|AOJ|Aomori|JP|JP-02|Aomori Airport|40.734|140.689|2|large|1
RJSC|GAJ|Higashine|JP|JP-06|Yamagata Airport|38.412|140.371|5|medium|1
RJSD|SDS|Sado|JP|JP-15|Sado Airport|38.060|138.414|4|medium|1
RJSF|FKS|Sukagawa|JP|JP-07|Fukushima Airport|37.227|140.431|3|medium|1
RJSH|HHE|Hachinohe|JP|JP-02|JMSDF Hachinohe Air Base / Hachinohe Airport|40.551|141.465|5|medium|0
RJSI|HNA|Hanamaki|JP|JP-03|Iwate Hanamaki Airport|39.429|141.135|4|medium|1
RJSK|AXT|Akita|JP|JP-05|Akita Airport|39.616|140.219|3|medium|1
RJSM|MSJ|Misawa|JP|JP-02|Misawa Airport / Misawa Air Base|40.703|141.368|6|medium|1
RJSN|KIJ|Niigata|JP|JP-15|Niigata Airport|37.954|139.112|3|large|1
RJSO||Mutsu|JP|JP-02|JMSDF Ōminato Base|41.233|141.132|5|small|0
RJSR|ONJ|Kitaakita|JP|JP-05|Odate Noshiro Airport|40.192|140.371|6|medium|1
RJSS|SDJ|Natori|JP|JP-04|Sendai Airport|38.140|140.917|2|large|1
RJST||Ishinomaki|JP|JP-04|JASDF Matsushima Air Base|38.405|141.220|9|medium|0
RJSU||Sendai|JP|JP-04|JGSDF Kasuminome Airfield|38.236|140.923|7|small|0
RJSY|SYO|Shonai|JP|JP-06|Shonai Airport|38.812|139.787|4|medium|1
RJTA|NJA|Ayase / Yamato|JP|JP-14|JMSDF Atsugi Air Base / Naval Air Facility Atsugi|35.455|139.450|9|medium|0
RJTC||Tachikawa|JP|JP-13|Tachikawa Airfield|35.712|139.403|7|small|0
RJTE||Tateyama|JP|JP-12|JMSDF Tateyama Air Base|34.987|139.829|5|medium|0
RJTF||Chofu|JP|JP-13|Chofu Airport|35.672|139.528|5|medium|1
RJTH|HAC|Hachijojima|JP|JP-13|Hachijojima Airport|33.115|139.786|2|medium|1
RJTI||Edogawa, Tokyo|JP|JP-13|Tokyo Heliport|35.636|139.839|6|heliport|0
RJTJ||Sayama|JP|JP-13|Iruma Air Base|35.842|139.411|9|medium|0
RJTK||Kisarazu|JP|JP-12|JGSDF Kisarazu Airfield|35.398|139.910|7|medium|0
RJTL||Matsudo|JP|JP-12|JMSDF Shimofusa Air Base|35.799|140.011|6|medium|0
RJTO|OIM|Izu Oshima|JP|JP-13|Oshima Airport|34.782|139.360|3|medium|1
RJTQ|MYE|Miyakejima|JP|JP-13|Miyakejima Airport|34.074|139.560|9|medium|1
RJTR||Sagamihara / Zama|JP|JP-14|Camp Zama Kastner Army Heliport|35.513|139.393|6|heliport|0
RJTT|HND|Tokyo|JP|JP-13|Tokyo Haneda International Airport|35.550|139.787|0|large|1
RJTU||Utsunomiya|JP|JP-09|Utsunomiya Air Field|36.514|139.871|4|medium|0
RJTX||Yokosuka|JP|JP-14|Yokosuka Heliport|35.290|139.680|6|heliport|0
RJTY|OKO|Fussa|JP|JP-13|Yokota Air Base|35.749|139.348|6|medium|0
RKJB|MWX|Muan (Piseo-ri)|KR|KR-46|Muan International Airport|34.991|126.383|3|large|1
RKJJ|KWJ|Gwangju|KR|KR-29|Gwangju Airport|35.123|126.805|6|medium|1
RKJK|KUV|Gunsan|KR|KR-45|Gunsan Airport / Gunsan Air Base|35.904|126.616|3|medium|1
RKJY|RSU|Yeosu|KR|KR-46|Yeosu Airport|34.842|127.617|9|medium|1
RKNF||Noinbong|KR|KR-42|Whang Ryeong Helipad|37.780|128.640|5|heliport|0
RKNN|KAG|Gangneung|KR|KR-42|Gangneung Airport (K-18)|37.754|128.944|5|medium|0
RKNR||Cheonpyeong-ri|KR|KR-47|Kotar Range Heliport|37.072|128.864|9|heliport|0
RKNW|WJU|Wonju|KR|KR-42|Wonju Airport / Hoengseong Air Base (K-38/K-46)|37.437|127.960|5|medium|1
RKNY|YNY|Gonghang-ro|KR|KR-42|Yangyang International Airport|38.060|128.670|3|large|1
RKPC|CJU|Jeju City|KR|KR-49|Jeju International Airport|33.512|126.493|2|large|1
RKPK|PUS|Busan|KR|KR-26|Gimhae International Airport|35.180|128.938|2|large|1
RKPM||Mosulpo|KR|KR-49|Mosulpo Airbase Heliport|33.294|126.163|5|heliport|0
RKPS|HIN|Sacheon|KR|KR-48|Sacheon Airport / Sacheon Air Base|35.089|128.072|4|medium|1
RKPU|USN|Ulsan|KR|KR-31|Ulsan Airport|35.593|129.352|4|medium|1
RKSC||Gunpo|KR|KR-41|Surisan Helipad|37.357|126.903|9|heliport|0
RKSD|||KR|KR-41|N 200 Heliport|37.172|126.916|9|heliport|0
RKSG||Pyeongtaek|KR|KR-41|Camp Humphreys (A-511) Desiderio Army Airfield|36.962|127.031|6|medium|0
RKSH||Byeollae-dong|KR|KR-41|Central 119 Rescue Heliport|37.671|127.110|9|heliport|0
RKSI|ICN|Seoul|KR|KR-28|Incheon International Airport|37.469|126.451|0|large|1
RKSJ|||KR|KR-42|Taesong-San Helipad|38.230|127.539|9|heliport|0
RKSM|SSN|Seongnam|KR|KR-41|Seoul Air Base (K-16)|37.445|127.113|6|medium|0
RKSN||Kooni|KR|KR-41|Kooni Range Heliport|37.036|126.759|9|heliport|0
RKSO|OSN|Pyeongtaek|KR|KR-41|Osan Air Base|37.091|127.029|4|medium|0
RKSP||Bukpo-ri, Baengnyeongdo|KR|KR-28|Bukpo-ri Heliport|37.955|124.669|4|heliport|0
RKSQ||Yeonpyeong-myeon|KR|KR-28|Yeonpyeong-Myeon Heliport|37.664|125.698|5|heliport|0
RKSS|GMP|Seoul|KR|KR-11|Seoul Gimpo International Airport|37.558|126.791|5|large|1
RKST||Dongduchon|KR|KR-41|Camp Casey-Dongduchon (Camp Mobile) (H-220) Airfield|37.921|127.055|9|small|0
RKSU||Utsokgogaet-gil|KR|KR-41|Yeoju Range Heliport|37.437|127.633|5|heliport|0
RKSV||Pyoripsan|KR|KR-28|Pyoripsan Heliport|37.779|126.382|9|heliport|0
RKSW|SWU|Suwon|KR|KR-41|Suwon Airport|37.239|127.007|6|medium|0
RKSX||Camp Stanley|KR|KR-41|Camp Stanley (H 207) Heliport|37.722|127.097|9|heliport|0
RKSY||Yongsan, Seoul|KR|KR-11|H 264 Heliport|37.528|126.976|6|heliport|0
RKTA||Taean|KR|KR-44|Taean Airport|36.594|126.297|9|small|0
RKTB||Paekado (Ul-do)|KR|KR-28|Paekado Helipad|37.026|125.997|4|heliport|0
RKTE|||KR|KR-43|Seongmu Airport|36.568|127.500|6|small|0
RKTG||Daegu|KR|KR-27|Camp Walker (H 805) Heliport|35.841|128.589|9|heliport|0
RKTH|KPO|Pohang|KR|KR-47|Pohang Airport (G-815/K-3)|35.988|129.420|4|medium|1
RKTI|JWO|Gimseang-ro|KR|KR-43|Jungwon Air Base/Chungju Airport|37.030|127.886|4|medium|0
RKTM||Mangilsan-ro|KR|KR-44|Mangilsan Heliport|36.937|126.445|9|heliport|0
RKTN|TAE|Daegu|KR|KR-27|Daegu International Airport|35.894|128.657|3|large|1
RKTP|HMY|Seosan|KR|KR-44|Seosan Air Base|36.704|126.486|4|small|0
RKTS||Pohang|KR|KR-47|POSCO Heliport|36.000|129.385|9|heliport|0
RKTU|CJJ|Cheongju|KR|KR-43|Cheongju International Airport|36.716|127.500|3|large|1
RKTW||Sohwang|KR|KR-44|Woong Cheon Heliport|36.219|126.550|9|heliport|0
RKTY|YEC|Yecheon-ri|KR|KR-47|Yecheon Airbase|36.630|128.350|4|medium|0
RKXX||Topyonri|KR|KR-41|C 265 Heliport|38.071|127.352|9|heliport|0
ROAH|OKA|Naha|JP|JP-47|Naha International Airport|26.192|127.640|1|large|1
RODE||Ie|JP|JP-47|Iejima Auxiliary Air Base|26.726|127.765|4|small|0
RODN|DNA|Okinawa|JP|JP-47|Kadena Air Base|26.352|127.769|6|large|0
ROIG|ISG|Ishigaki|JP|JP-47|New Ishigaki Airport|24.396|124.245|1|medium|1
ROKJ|UEO|Kumejima|JP|JP-47|Kumejima Airport|26.363|126.714|3|medium|1
ROMD|MMD|Minamidaito|JP|JP-47|Minamidaito Airport|25.846|131.263|1|medium|1
ROMY|MMY|Miyakojima|JP|JP-47|Miyako Airport|24.783|125.295|3|medium|1
RORA|AGJ|Aguni|JP|JP-47|Aguni Airport|26.593|127.240|9|small|1
RORH|HTR|Taketomi|JP|JP-47|Hateruma Airport|24.060|123.806|9|small|0
RORK|KTD|Kitadaitōjima|JP|JP-47|Kitadaito Airport|25.945|131.327|6|medium|1
RORS|SHI|Miyakojima|JP|JP-47|Shimojishima Airport|24.827|125.145|6|medium|1
RORT|TRA|Tarama|JP|JP-47|Tarama Airport|24.654|124.675|5|medium|1
RORY|RNJ|Yoron|JP|JP-46|Yoron Airport|27.044|128.402|4|medium|1
ROTM|||JP|JP-47|Futenma Marine Corps Air Station|26.274|127.756|6|medium|0
ROYN|OGN|Yonaguni|JP|JP-47|Yonaguni Airport|24.467|122.980|3|medium|1
RPLB|SFS|Olongapo|PH|PH-ZMB|Subic Bay International Airport / Naval Air Station Cubi Point|14.795|120.272|5|large|1
RPLC|CRK|Mabalacat|PH|PH-PAM|Clark International Airport / Clark Air Base|15.186|120.560|4|large|1
RPLI|LAO|Laoag City|PH|PH-ILN|Laoag International Airport|18.175|120.531|2|large|1
RPLL|MNL|Manila (Pasay)|PH|PH-00|Ninoy Aquino International Airport|14.509|121.020|0|large|1
RPMD|DVO|Davao|PH|PH-DVO|Francisco Bangoy International Airport|7.126|125.646|2|large|1
RPML||Cagayan de Oro|PH|PH-CGY|Lumbia Airfield|8.415|124.611|3|small|0
RPMP|PAG|Pagadian|PH|PH-ZAS|Pagadian Airport|7.826|123.460|9|medium|1
RPMR|GES|General Santos|PH|PH-SCO|General Santos International Airport|6.057|125.096|3|large|1
RPMS|SUG|Surigao City|PH|PH-SUN|Surigao Airport|9.756|125.481|9|medium|1
RPMZ|ZAM|Zamboanga|PH|PH-ZMC|Zamboanga International Airport|6.922|122.060|2|large|1
RPUA||Agutaya|PH|PH-PLW|Pamalican Airstrip|11.359|120.727|9|small|0
RPUB|BAG|Baguio|PH|PH-BAG|Loakan Airport|16.375|120.620|9|medium|0
RPUD|DTE|Daet|PH|PH-CAN|Daet Airport|14.129|122.980|9|medium|0
RPUH|SJI|San Jose|PH|PH-MDC|San Jose Airport|12.361|121.047|9|medium|1
RPUI||Iba|PH|PH-ZMB|Iba Airport|15.326|119.969|9|small|0
RPUK||Calapan|PH|PH-MDR|Calapan National Airport|13.423|121.202|9|small|0
RPUN|WNP|Naga|PH|PH-CAS|Naga Airport|13.585|123.270|9|medium|1
RPUO|BSO|Basco|PH|PH-BTN|Basco Airport|20.451|121.980|9|medium|1
RPUQ||Vigan City|PH|PH-ILS|Vigan Airport|17.555|120.356|9|small|0
RPUR|BQA|Baler|PH|PH-AUR|Dr. Juan C. Angara Airport|15.729|121.500|9|medium|0
RPUT|TUG|Tuguegarao City|PH|PH-CAG|Tuguegarao Airport|17.643|121.733|9|medium|1
RPUV|VRC|Virac|PH|PH-CAT|Virac Airport|13.576|124.206|9|medium|1
RPUW|MRQ|Gasan|PH|PH-MAD|Marinduque Airport|13.361|121.826|9|medium|0
RPVA|TAC|Tacloban City|PH|PH-LEY|Daniel Z. Romualdez Airport|11.228|125.028|3|medium|1
RPVD|DGT|Dumaguete City|PH|PH-NER|Sibulan Airport|9.334|123.302|3|medium|1
RPVF|CRM|Catarman|PH|PH-NSA|Catarman National Airport|12.502|124.635|9|medium|1
RPVG||Guiuan|PH|PH-EAS|Guiuan Airport|11.035|125.742|9|small|0
RPVI|ILO|Cabatuan|PH|PH-ILI|Iloilo International Airport|10.833|122.493|9|large|1
RPVJ|MBT|Masbate|PH|PH-MAS|Moises R. Espinosa Airport|12.370|123.630|9|medium|1
RPVK|KLO|Kalibo|PH|PH-AKL|Kalibo International Airport|11.679|122.376|3|large|1
RPVM|CEB|Cebu City/Lapu-Lapu City|PH|PH-CEB|Mactan Cebu International Airport|10.309|123.980|1|large|1
RPVP|PPS|Puerto Princesa|PH|PH-PLW|Puerto Princesa International Airport / PAF Antonio Bautista Air Base|9.742|118.759|2|large|1
RPVR|RXS|Roxas City|PH|PH-CAP|Roxas Airport|11.598|122.752|9|medium|1
SAAC|COC|Concordia|AR|AR-E|Comodoro Pierrestegui Airport|-31.297|-57.997|9|medium|0
SAAG|GHU|Gualeguaychu|AR|AR-E|Gualeguaychu Airport|-33.006|-58.613|9|medium|0
SAAP|PRA|Parana|AR|AR-E|General Urquiza Airport|-31.795|-60.480|9|medium|1
SAAR|ROS|Rosario|AR|AR-S|Rosario Islas Malvinas International Airport|-32.904|-60.785|2|large|1
SAAU||Villaguay|AR|AR-E|Villaguay Airport|-31.855|-59.076|9|small|0
SAAV|SFN|Santa Fe|AR|AR-S|Sauce Viejo Airport|-31.712|-60.812|9|medium|1
SABE|AEP|Buenos Aires|AR|AR-C|Aeroparque Jorge Newbery|-34.559|-58.416|6|large|1
SACI||Pilar|AR|AR-X|Pilar Airport|-31.682|-63.864|9|small|0
SACO|COR|Cordoba|AR|AR-X|Ingeniero Aeronáutico Ambrosio L.V. Taravella International Airport|-31.312|-64.208|1|large|1
SACT||Gobernador Gordillo|AR|AR-F|Chamical Airport|-30.345|-66.294|9|medium|0
SACV||Villa de María de Río Seco|AR|AR-X|Villa de María de Río Seco Airport|-29.900|-63.683|9|small|0
SADF||San Fernando|AR|AR-B|San Fernando Airport|-34.453|-58.590|6|medium|0
SADJ||General Sarmiento|AR|AR-B|Mariano Moreno Airport|-34.561|-58.790|6|small|0
SADL|LPG|La Plata|AR|AR-B|La Plata Airport|-34.972|-57.895|9|medium|0
SADM||Morón|AR|AR-B|Morón Airport|-34.676|-58.643|7|small|0
SADP|EPA|El Palomar|AR|AR-B|El Palomar Airport|-34.610|-58.613|9|medium|0
SAEZ|EZE|Buenos Aires (Ezeiza)|AR|AR-B|Ezeiza International Airport - Ministro Pistarini|-34.822|-58.536|0|large|1
SAME|MDZ|Mendoza|AR|AR-M|Governor Francisco Gabrielli International Airport|-32.832|-68.793|2|large|1
SAMI||San Martin|AR|AR-M|Aeroclub San Martín|-33.062|-68.509|9|small|0
SAMJ||Jachal|AR|AR-J|Jachal Airport|-30.248|-68.765|9|small|0
SAMM|LGS|Malargue|AR|AR-M|Comodoro D.R. Salomón Airport|-35.494|-69.574|9|medium|0
SAMR|AFA|San Rafael|AR|AR-M|Suboficial Ay Santiago Germano Airport|-34.588|-68.404|3|medium|1
SAMS||San Carlos|AR|AR-M|San Carlos Airport|-33.776|-69.054|9|small|0
SAMU||Uspallata|AR|AR-M|Uspallata Airport|-32.539|-69.346|9|small|0
SANC|CTC|Catamarca|AR|AR-K|Coronel Felipe Varela International Airport|-28.593|-65.751|9|medium|1
SANE|SDE|Santiago del Estero|AR|AR-G|Vicecomodoro Angel D. La Paz Aragonés Airport|-27.766|-64.310|9|medium|1
SANL|IRJ|La Rioja|AR|AR-F|Capitan V A Almonacid Airport|-29.382|-66.796|9|medium|1
SANO||Chilecito|AR|AR-F|Chilecito Airport|-29.224|-67.439|9|small|0
SANR|RHD|Termas de Río Hondo|AR|AR-G|Termas de Río Hondo international Airport|-27.497|-64.936|3|medium|1
SANT|TUC|San Miguel de Tucumán|AR|AR-T|Teniente Benjamín Matienzo International Airport|-26.837|-65.104|2|large|1
SANU|UAQ|San Juan|AR|AR-J|Domingo Faustino Sarmiento Airport|-31.572|-68.418|3|medium|1
SANW|CRR|Ceres|AR|AR-S|Ceres Airport|-29.872|-61.928|9|small|0
SAOC|RCU|Rio Cuarto|AR|AR-X|Area De Material Airport|-33.085|-64.261|3|medium|0
SAOD|VDR|Villa Dolores|AR|AR-X|Villa Dolores Airport|-31.945|-65.146|9|medium|0
SAOL||Laboulaye|AR|AR-X|Laboulaye Airport|-34.135|-63.362|9|small|0
SAOM||Marcos Juarez|AR|AR-X|Marcos Juarez Airport|-32.684|-62.158|9|small|0
SAOR|VME|Villa Mercedes|AR|AR-D|Villa Reynolds Airport|-33.730|-65.387|9|medium|0
SAOS|RLO|Merlo|AR|AR-D|Valle Del Conlara International Airport|-32.385|-65.187|6|small|0
SAOU|LUQ|San Luis|AR|AR-D|Brigadier Mayor D Cesar Raul Ojeda Airport|-33.273|-66.356|3|medium|1
SARC|CNQ|Corrientes|AR|AR-W|Corrientes Airport|-27.445|-58.762|6|medium|1
SARE|RES|Resistencia|AR|AR-H|Resistencia International Airport|-27.450|-59.056|1|large|1
SARF|FMA|Formosa|AR|AR-P|Formosa National Airport|-26.213|-58.228|3|medium|1
SARI|IGR|Puerto Iguazu|AR|AR-N|Cataratas Del Iguazú International Airport|-25.737|-54.473|1|medium|1
SARL|AOL|Paso de los Libres|AR|AR-W|Paso De Los Libres Airport|-29.689|-57.152|6|medium|0
SARM|MCS|Monte Caseros|AR|AR-W|Monte Caseros Airport|-30.272|-57.640|9|medium|0
SARP|PSS|Posadas|AR|AR-N|Libertador Gral D Jose De San Martin Airport|-27.386|-55.971|3|medium|1
SARS|PRQ|Presidencia Roque Sáenz Peña|AR|AR-H|Termal Airport|-26.754|-60.492|9|small|0
SASA|SLA|Salta|AR|AR-A|Martín Miguel de Güemes International Airport|-24.856|-65.486|1|large|1
SASJ|JUJ|San Salvador de Jujuy|AR|AR-Y|Gobernador Horacio Guzman International Airport|-24.393|-65.098|4|large|1
SASO|ORA|Orán|AR|AR-A|Orán Airport|-23.153|-64.329|9|medium|0
SASQ||La Quiaca|AR|AR-Y|La Quiaca Airport|-22.165|-65.570|9|small|0
SASR||Rivadavia|AR|AR-A|Rivadavia Airport|-24.186|-62.862|9|small|0
SAST|TTG|Tartagal|AR|AR-A|General Enrique Mosconi Airport|-22.617|-63.793|9|medium|0
SATR|RCQ|Reconquista|AR|AR-S|Reconquista Airport|-29.210|-59.683|6|medium|0
SATU|UZU|Curuzu Cuatia|AR|AR-W|Curuzu Cuatia Airport|-29.771|-57.979|9|medium|0
SAVB|EHL|El Bolsón|AR|AR-R|El Bolsón Airfield|-41.943|-71.532|9|medium|0
SAVC|CRD|Comodoro Rivadavia|AR|AR-U|General Enrique Mosconi International Airport|-45.787|-67.463|0|large|1
SAVE|EQS|Esquel|AR|AR-U|Esquel Brigadier Antonio Parodi International Airport|-42.908|-71.140|4|medium|1
SAVP||Paso de los Indios|AR|AR-U|Paso De Los Indios Airport|-43.867|-69.050|9|small|0
SAVT|REL|Rawson|AR|AR-U|Almirante Marco Andres Zar Airport|-43.211|-65.270|2|medium|1
SAVV|VDM|Viedma / Carmen de Patagones|AR|AR-R|Gobernador Castello Airport|-40.869|-63.000|9|medium|1
SAVY|PMY|Puerto Madryn|AR|AR-U|El Tehuelche Airport|-42.759|-65.103|6|medium|1
SAWB||Marambio Base|AQ|AQ-U-A|Gustavo Marambio Airport|-64.238|-56.631|6|small|0
SAWC|FTE|El Calafate|AR|AR-Z|El Calafate - Commander Armando Tola International Airport|-50.280|-72.053|3|medium|1
SAWD|PUD|Puerto Deseado|AR|AR-Z|Puerto Deseado Airport|-47.735|-65.904|9|medium|1
SAWE|RGA|Rio Grande|AR|AR-V|Gobernador Ramón Trejo Noel International Airport|-53.778|-67.749|3|medium|1
SAWG|RGL|Rio Gallegos|AR|AR-Z|Piloto Civil Norberto Fernández International Airport|-51.609|-69.309|2|large|1
SAWH|USH|Ushuaia|AR|AR-V|Ushuaia - Malvinas Argentinas International Airport|-54.843|-68.296|0|medium|1
SAWJ|ULA|San Julian|AR|AR-Z|Capitan D Daniel Vazquez Airport|-49.307|-67.803|9|medium|0
SAWP|PMQ|Perito Moreno|AR|AR-Z|Perito Moreno Jalil Hamer Airport|-46.538|-70.979|9|medium|1
SAWR|GGS|Gobernador Gregores|AR|AR-Z|Gobernador Gregores Airport|-48.783|-70.150|9|small|1
SAWU|RZA|Puerto Santa Cruz|AR|AR-Z|Santa Cruz Airport|-50.017|-68.579|9|medium|0
SAZA||Azul|AR|AR-B|Azul Airport|-36.837|-59.880|9|small|0
SAZB|BHI|Bahía Blanca|AR|AR-B|Comandante Espora Airport|-38.725|-62.169|3|medium|1
SAZD||Dolores|AR|AR-B|Dolores Airport|-36.322|-57.721|9|small|0
SAZE||Pigüé|AR|AR-B|Pigüé Airport|-37.607|-62.383|9|small|0
SAZG|GPO|General Pico|AR|AR-L|General Pico Airport|-35.696|-63.758|9|medium|0
SAZH|OYO|Tres Arroyos|AR|AR-B|Tres Arroyos Airport|-38.387|-60.330|9|medium|0
SAZM|MDQ|Mar del Plata|AR|AR-B|Ástor Piazzola International Airport|-37.934|-57.573|2|medium|1
SAZN|NQN|Neuquén|AR|AR-Q|Presidente Perón International Airport|-38.949|-68.156|1|large|1
SAZP|PEH|Pehuajó|AR|AR-B|Comodoro Pedro Zanni Airport|-35.845|-61.858|9|medium|0
SAZQ||Rio Colorado|AR|AR-R|Rio Colorado Airport|-38.995|-64.141|9|small|0
SAZR|RSA|Santa Rosa|AR|AR-L|Santa Rosa Airport|-36.588|-64.276|3|medium|1
SAZS|BRC|San Carlos de Bariloche|AR|AR-R|Teniente Luis Candelaria International Airport|-41.151|-71.158|3|large|1
SAZT|TDL|Tandil|AR|AR-B|Héroes de Malvinas Airport|-37.235|-59.229|9|medium|0
SAZV|VLG|Villa Gesell|AR|AR-B|Villa Gesell Airport|-37.235|-57.029|9|medium|0
SAZY|CPC|Chapelco/San Martin de los Andes|AR|AR-Q|Aviador C. Campos Airport|-40.075|-71.137|9|medium|1
SBAA|CDJ|Conceição do Araguaia|BR|BR-PA|Conceição do Araguaia Airport|-8.348|-49.301|3|medium|0
SBAC|ARX|Aracati|BR|BR-CE|Aracati Dragão do Mar Regional Airport|-4.569|-37.805|4|medium|0
SBAF||Rio de Janeiro|BR|BR-RJ|Campo Délio Jardim de Mattos Airport|-22.875|-43.385|6|medium|0
SBAN||Anápolis|BR|BR-GO|Anápolis Airbase|-16.229|-48.964|5|medium|0
SBAQ|AQA|Araraquara|BR|BR-SP|Araraquara Airport|-21.812|-48.133|4|medium|1
SBAR|AJU|Aracaju|BR|BR-SE|Aracaju - Santa Maria Airport|-10.984|-37.073|3|medium|1
SBAT|AFL|Alta Floresta|BR|BR-MT|Piloto Osvaldo Marques Dias Airport|-9.866|-56.106|1|medium|1
SBAU|ARU|Araçatuba|BR|BR-SP|Araçatuba Airport|-21.141|-50.425|4|medium|1
SBAX|AAX|Araxá|BR|BR-MG|Romeu Zema Airport|-19.563|-46.960|4|medium|1
SBBE|BEL|Belém|BR|BR-PA|Val de Cans/Júlio Cezar Ribeiro International Airport|-1.379|-48.476|2|large|1
SBBG|BGX|Bagé|BR|BR-RS|Comandante Gustavo Kraemer Airport|-31.390|-54.112|3|medium|0
SBBH|PLU|Belo Horizonte|BR|BR-MG|Pampulha - Carlos Drummond de Andrade Airport|-19.851|-43.950|6|medium|0
SBBI|BFH|Curitiba|BR|BR-PR|Bacacheri Airport|-25.405|-49.232|6|medium|0
SBBQ||Barbacena|BR|BR-MG|Major Brigadeiro Doorgal Borges Airport|-21.267|-43.761|3|medium|0
SBBR|BSB|Brasília|BR|BR-DF|Presidente Juscelino Kubitschek International Airport|-15.869|-47.921|0|large|1
SBBU|BAU|Bauru|BR|BR-SP|Bauru Airport|-22.345|-49.054|3|small|0
SBBV|BVB|Boa Vista|BR|BR-RR|Atlas Brasil Cantanhede International Airport|2.846|-60.691|0|medium|1
SBBW|BPG|Barra do Garças|BR|BR-MT|Barra do Garças Airport|-15.861|-52.389|2|medium|0
SBCA|CAC|Cascavel|BR|BR-PR|Coronel Adalberto Mendes da Silva Airport|-25.000|-53.501|4|medium|1
SBCB|CFB|Cabo Frio|BR|BR-RJ|Cabo Frio Airport|-22.921|-42.072|4|small|1
SBCC||Novo Progresso|BR|BR-PA|Campo de Provas Brigadeiro Veloso|-9.334|-54.965|3|medium|0
SBCF|CNF|Belo Horizonte|BR|BR-MG|Tancredo Neves International Airport|-19.636|-43.967|2|large|1
SBCG|CGR|Campo Grande|BR|BR-MS|Campo Grande Airport|-20.470|-54.674|3|medium|1
SBCH|XAP|Chapecó|BR|BR-SC|Serafin Enoss Bertaso Airport|-27.134|-52.657|3|medium|1
SBCI|CLN|Carolina|BR|BR-MA|Brig. Lysias Augusto Rodrigues Airport|-7.320|-47.459|2|medium|0
SBCJ|CKS|Parauapebas|BR|BR-PA|Carajás Airport|-6.118|-50.003|3|medium|1
SBCO||Porto Alegre|BR|BR-RS|Canoas Air Force Base|-29.946|-51.144|6|medium|0
SBCP|CAW|Campos dos Goytacazes|BR|BR-RJ|Bartolomeu Lisandro Airport|-21.698|-41.302|4|medium|1
SBCR|CMG|Corumbá|BR|BR-MS|Corumbá International Airport|-19.012|-57.673|6|medium|1
SBCT|CWB|Curitiba|BR|BR-PR|Curitiba-Afonso Pena International Airport|-25.529|-49.176|0|large|1
SBCX|CXJ|Caxias do Sul|BR|BR-RS|Hugo Cantergiani Regional Airport|-29.197|-51.188|4|medium|1
SBCY|CGB|Cuiabá|BR|BR-MT|Várzea Grande–Marechal Rondon International Airport|-15.653|-56.117|1|large|1
SBCZ|CZS|Cruzeiro Do Sul|BR|BR-AC|Cruzeiro do Sul Airport|-7.600|-72.770|2|medium|1
SBDN|PPB|Presidente Prudente|BR|BR-SP|Presidente Prudente Airport|-22.175|-51.425|2|medium|1
SBEG|MAO|Manaus|BR|BR-AM|Eduardo Gomes International Airport|-3.039|-60.050|1|large|1
SBEK|JCR|Jacareacanga|BR|BR-PA|Jacareacanga Airport|-6.233|-57.777|2|medium|0
SBES||São Pedro da Aldeia|BR|BR-RJ|Tenente Jorge Henrique Möller Airport|-22.813|-42.093|6|small|0
SBFI|IGU|Foz do Iguaçu|BR|BR-PR|Cataratas International Airport|-25.594|-54.489|6|large|1
SBFL|FLN|Florianópolis|BR|BR-SC|Hercílio Luz International Airport|-27.670|-48.553|2|large|1
SBFN|FEN|Fernando de Noronha|BR|BR-PE|Fernando de Noronha Airport|-3.855|-32.423|2|medium|1
SBFS||Campos dos Goytacazes|BR|BR-RJ|Farol de São Tomé Heliport|-22.031|-41.069|5|heliport|0
SBFZ|FOR|Fortaleza|BR|BR-CE|Pinto Martins International Airport|-3.776|-38.533|0|large|1
SBGL|GIG|Rio De Janeiro|BR|BR-RJ|Rio de Janeiro Galeão – Tom Jobim International Airport|-22.810|-43.251|1|large|1
SBGM|GJM|Guajará-Mirim|BR|BR-RO|Guajará-Mirim Airport|-10.786|-65.285|4|medium|0
SBGO|GYN|Goiânia|BR|BR-GO|Santa Genoveva International Airport|-16.632|-49.221|3|large|1
SBGR|GRU|São Paulo|BR|BR-SP|São Paulo/Guarulhos–Governor André Franco Montoro International Airport|-23.431|-46.470|2|large|1
SBGW|GUJ|Guaratinguetá|BR|BR-SP|Edu Chaves Field|-22.792|-45.205|3|medium|0
SBHT|ATM|Altamira|BR|BR-PA|Altamira Interstate Airport|-3.253|-52.254|3|medium|1
SBIC|ITA|Itacoatiara|BR|BR-AM|Itacoatiara Airport|-3.127|-58.482|3|medium|0
SBIH|ITB|Itaituba|BR|BR-PA|Itaituba Airport|-4.242|-56.001|3|medium|1
SBIL|IOS|Ilhéus|BR|BR-BA|Bahia - Jorge Amado Airport|-14.816|-39.033|3|medium|1
SBIP|IPN|Ipatinga|BR|BR-MG|Usiminas Airport|-19.471|-42.488|3|medium|1
SBIT|ITR|Itumbiara|BR|BR-GO|Francisco Vilela do Amaral Airport|-18.445|-49.213|3|small|0
SBIZ|IMP|Imperatriz|BR|BR-MA|Prefeito Renato Moreira Airport|-5.531|-47.460|3|medium|1
SBJF|JDF|Juiz de Fora|BR|BR-MG|Francisco de Assis Airport|-21.791|-43.386|4|medium|1
SBJP|JPA|João Pessoa|BR|BR-PB|Presidente Castro Pinto International Airport|-7.149|-34.951|4|large|1
SBJR|RRJ|Rio de Janeiro|BR|BR-RJ|Jacarepaguá - Roberto Marinho Airport|-22.987|-43.372|6|medium|0
SBJU|JDO|Juazeiro do Norte|BR|BR-CE|Orlando Bezerra de Menezes Airport|-7.219|-39.269|3|small|1
SBJV|JOI|Joinville|BR|BR-SC|Lauro Carneiro de Loyola Airport|-26.225|-48.797|4|medium|1
SBKG|CPV|Campina Grande|BR|BR-PB|Presidente João Suassuna Airport|-7.270|-35.896|4|medium|1
SBKP|VCP|Campinas|BR|BR-SP|Viracopos International Airport|-23.007|-47.135|4|large|1
SBLB||Macaé|BR|BR-RJ|Petrobras P-25 Platform Helideck|-22.109|-39.917|3|heliport|0
SBLE|LEC|Lençóis|BR|BR-BA|Coronel Horácio de Mattos Airport|-12.482|-41.277|3|small|1
SBLO|LDB|Londrina|BR|BR-PR|Governor José Richa Airport|-23.334|-51.128|3|medium|1
SBLP|LAZ|Bom Jesus da Lapa|BR|BR-BA|Bom Jesus da Lapa Airport|-13.262|-43.408|2|medium|0
SBLS||Lagoa Santa|BR|BR-MG|Lagoa Santa Air Base|-19.662|-43.897|6|small|0
SBMA|MAB|Marabá|BR|BR-PA|João Correa da Rocha Airport|-5.369|-49.138|1|medium|1
SBMD|MEU|Almeirim|BR|BR-PA|Monte Dourado - Serra do Areão Airport|-0.890|-52.602|3|medium|0
SBME|MEA|Macaé|BR|BR-RJ|Macaé Benedito Lacerda Airport|-22.343|-41.766|3|medium|0
SBMG|MGF|Maringá|BR|BR-PR|Regional de Maringá - Sílvio Name Júnior Airport|-23.476|-52.016|4|medium|1
SBMK|MOC|Montes Claros|BR|BR-MG|Mário Ribeiro Airport|-16.707|-43.819|2|medium|1
SBML|MII|Marília|BR|BR-SP|Frank Miloye Milenkowichi–Marília State Airport|-22.197|-49.926|4|medium|1
SBMN|PLL|Manaus|BR|BR-AM|Ponta Pelada Airport / Manaus Air Base|-3.146|-59.986|6|medium|0
SBMO|MCZ|Maceió|BR|BR-AL|Zumbi dos Palmares International Airport|-9.513|-35.792|3|large|1
SBMQ|MCP|Macapá|BR|BR-AP|Macapá - Alberto Alcolumbre International Airport|0.051|-51.072|0|medium|1
SBMS|MVF|Mossoró|BR|BR-RN|Dix-Sept Rosado Airport|-5.202|-37.364|3|medium|1
SBMT|RTE|São Paulo|BR|BR-SP|Campo de Marte Airport|-23.509|-46.638|6|medium|0
SBMY|MNX|Manicoré|BR|BR-AM|Manicoré Airport|-5.811|-61.278|2|medium|1
SBNF|NVT|Navegantes|BR|BR-SC|Ministro Victor Konder International Airport|-26.879|-48.651|4|large|1
SBNM|GEL|Santo Ângelo|BR|BR-RS|Santo Ângelo Airport|-28.283|-54.170|3|medium|1
SBNT|NAT|Natal|BR|BR-RN|Natal Air Force Base|-5.911|-35.248|3|medium|0
SBOI|OYK|Oiapoque|BR|BR-AP|Oiapoque Airport|3.854|-51.797|3|medium|0
SBPA|POA|Porto Alegre|BR|BR-RS|Porto Alegre-Salgado Filho International Airport|-29.994|-51.167|1|large|1
SBPB|PHB|Parnaíba|BR|BR-PI|Parnaíba - Prefeito Doutor João Silva Filho International Airport|-2.894|-41.732|3|medium|1
SBPC|POO|Poços De Caldas|BR|BR-MG|Poços de Caldas - Embaixador Walther Moreira Salles Airport|-21.843|-46.570|4|medium|0
SBPF|PFB|Passo Fundo|BR|BR-RS|Lauro Kurtz Airport|-28.244|-52.328|3|medium|1
SBPG|PGZ|Ponta Grossa|BR|BR-PR|Ponta Grossa Airport - Comandante Antonio Amilton Beraldo|-25.184|-50.144|3|medium|1
SBPJ|PMW|Palmas|BR|BR-TO|Brigadeiro Lysias Rodrigues Airport|-10.291|-48.357|1|medium|1
SBPK|PET|Pelotas|BR|BR-RS|João Simões Lopes Neto International Airport|-31.717|-52.328|3|medium|1
SBPL|PNZ|Petrolina|BR|BR-PE|Senador Nilo Coelho Airport|-9.362|-40.569|2|medium|1
SBPP|PMG|Ponta Porã|BR|BR-MS|Ponta Porã Airport|-22.550|-55.703|2|medium|1
SBPR||Belo Horizonte|BR|BR-MG|Carlos Prates Airport|-19.910|-43.989|6|small|0
SBPS|BPS|Porto Seguro|BR|BR-BA|Porto Seguro International Airport|-16.438|-39.081|2|large|1
SBPV|PVH|Porto Velho|BR|BR-RO|Governador Jorge Teixeira de Oliveira International Airport|-8.708|-63.902|0|large|1
SBRB|RBR|Rio Branco|BR|BR-AC|Rio Branco-Plácido de Castro International Airport|-9.869|-67.894|3|large|1
SBRF|REC|Recife|BR|BR-PE|Recife/Guararapes - Gilberto Freyre International Airport|-8.127|-34.923|2|large|1
SBRJ|SDU|Rio de Janeiro|BR|BR-RJ|Santos Dumont Airport|-22.910|-43.163|6|large|1
SBRP|RAO|Ribeirão Preto|BR|BR-SP|Leite Lopes Airport|-21.134|-47.774|3|medium|1
SBSC|SNZ|Rio de Janeiro|BR|BR-RJ|Santa Cruz Air Force Base|-22.932|-43.719|5|medium|0
SBSG|NAT|Natal|BR|BR-RN|Rio Grande do Norte/São Gonçalo do Amarante–Governador Aluízio Alves International Airport|-5.770|-35.367|6|large|1
SBSJ|SJK|São José Dos Campos|BR|BR-SP|Professor Urbano Ernesto Stumpf Airport|-23.229|-45.861|4|medium|1
SBSL|SLZ|São Luís|BR|BR-MA|Marechal Cunha Machado International Airport|-2.586|-44.235|1|large|1
SBSM|RIA|Santa Maria|BR|BR-RS|Santa Maria Airport|-29.711|-53.688|3|medium|1
SBSN|STM|Santarém|BR|BR-PA|Santarém - Maestro Wilson Fonseca International Airport|-2.422|-54.793|2|medium|1
SBSP|CGH|São Paulo|BR|BR-SP|Congonhas–Deputado Freitas Nobre Airport|-23.628|-46.655|6|large|1
SBSR|SJP|São José do Rio Preto|BR|BR-SP|Prof. Eribelto Manoel Reino State Airport|-20.817|-49.407|3|medium|1
SBST|SSZ|Guarujá|BR|BR-SP|Santos Nero Moura Air Base / Guarujá Airport|-23.928|-46.300|4|medium|0
SBSV|SSA|Salvador|BR|BR-BA|Deputado Luiz Eduardo Magalhães International Airport|-12.909|-38.322|1|large|1
SBTA||Taubaté|BR|BR-SP|Base de Aviação de Taubaté|-23.040|-45.516|5|medium|0
SBTC|UNA|Una|BR|BR-BA|Una-Comandatuba Airport|-15.354|-38.999|4|small|1
SBTD|TOW|Toledo|BR|BR-PR|Toledo - Luiz Dalcanale Filho Municipal Airport|-24.686|-53.697|5|small|1
SBTE|THE|Teresina|BR|BR-PI|Senador Petrônio Portela Airport|-5.060|-42.824|2|medium|1
SBTF|TFF|Tefé|BR|BR-AM|Tefé Airport|-3.383|-64.724|2|medium|1
SBTK|TRQ|Tarauacá|BR|BR-AC|Tarauacá Airport|-8.156|-70.783|3|medium|0
SBTT|TBT|Tabatinga|BR|BR-AM|Tabatinga International Airport|-4.256|-69.936|1|medium|1
SBTU|TUR|Tucuruí|BR|BR-PA|Tucuruí Airport|-3.786|-49.720|3|medium|1
SBUA|SJL|São Gabriel da Cachoeira|BR|BR-AM|São Gabriel da Cachoeira Airport|-0.148|-66.986|1|medium|1
SBUF|PAV|Paulo Afonso|BR|BR-BA|Paulo Afonso Airport|-9.401|-38.251|3|medium|1
SBUG|URG|Uruguaiana|BR|BR-RS|Rubem Berta Airport|-29.782|-57.038|2|medium|1
SBUL|UDI|Uberlândia|BR|BR-MG|Ten. Cel. Aviador César Bombonato Airport|-18.884|-48.226|4|medium|1
SBUR|UBA|Uberaba|BR|BR-MG|Mário de Almeida Franco Airport|-19.765|-47.965|2|medium|1
SBUY|RPU|Urucu|BR|BR-AM|Urucu Airport|-4.884|-65.355|3|small|0
SBVH|BVH|Vilhena|BR|BR-RO|Brigadeiro Camarão Airport|-12.694|-60.098|2|medium|1
SBVT|VIX|Vitória|BR|BR-ES|Eurico de Aguiar Salles International Airport|-20.258|-40.285|1|large|1
SBYA||São Gabriel da Cachoeira|BR|BR-AM|Iauaretê Airport|0.610|-69.180|3|small|0
SBYS||Pirassununga|BR|BR-SP|Campo Fontenelle|-21.985|-47.341|3|medium|0
SCAP|WAP|Palena|CL|CL-LL|Alto Palena Airport|-43.611|-71.805|5|small|0
SCAR|ARI|Arica|CL|CL-AP|Chacalluta International Airport|-18.348|-70.339|2|medium|1
SCAS|WPA|Puerto Aysén|CL|CL-AI|Cabo Juan Román Airfield|-45.399|-72.670|5|small|0
SCAT|CPO|Copiapo|CL|CL-AT|Desierto de Atacama Airport|-27.261|-70.779|1|medium|1
SCBA|BBA|Balmaceda|CL|CL-AI|Balmaceda Airport|-45.916|-71.689|1|medium|1
SCCC|CCH|Chile Chico|CL|CL-AI|Chile Chico Airport|-46.583|-71.686|4|medium|0
SCCF|CJC|Calama|CL|CL-AN|El Loa Airport|-22.498|-68.904|3|medium|1
SCCH|YAI|Chillan|CL|CL-NB|Gral. Bernardo O´Higgins Airport|-36.583|-72.031|4|medium|0
SCCI|PUQ|Punta Arenas|CL|CL-MA|President Carlos Ibáñez International Airport|-53.003|-70.855|3|large|1
SCCY|GXQ|Coyhaique|CL|CL-AI|Teniente Vidal Airport|-45.594|-72.106|5|medium|0
SCDA|IQQ|Iquique|CL|CL-TA|Diego Aracena International Airport|-20.536|-70.181|3|large|1
SCEL|SCL|Santiago|CL|CL-RM|Comodoro Arturo Merino Benítez International Airport|-33.390|-70.795|0|large|1
SCER||Quintero|CL|CL-VS|Quintero Airport|-32.799|-71.519|9|small|0
SCFA|ANF|Antofagasta|CL|CL-AN|Andrés Sabella Gálvez International Airport|-23.445|-70.445|1|large|1
SCFM|WPR|Porvenir|CL|CL-MA|Captain Fuentes Martinez Airport|-53.254|-70.319|5|medium|0
SCFT|FFU|Futaleufu|CL|CL-LL|Futaleufú Airport|-43.189|-71.851|3|small|0
SCGE|LSQ|Los Angeles|CL|CL-BI|María Dolores Airport|-37.402|-72.425|4|small|0
SCGZ|WPU|Puerto Williams|CL|CL-MA|Guardia Marina Zañartu Airport|-54.931|-67.626|5|medium|0
SCHA||Copiapo|CL|CL-AT|Chamonate Airport|-27.297|-70.413|9|small|0
SCHR|LGR|Cochrane|CL|CL-AI|Cochrane Airport|-47.244|-72.588|3|medium|0
SCIC||Curico|CL|CL-ML|General Freire Airport|-34.967|-71.216|3|small|0
SCIE|CCP|Concepcion|CL|CL-BI|Carriel Sur International Airport|-36.772|-73.063|2|large|1
SCIP|IPC|Isla De Pascua|CL|CL-VS|Mataveri International Airport|-27.165|-109.421|0|large|1
SCIR||Isla Robinson Crusoe|CL|CL-VS|Robinson Crusoe Airport|-33.665|-78.930|1|small|0
SCJO|ZOS|Osorno|CL|CL-LL|Cañal Bajo Carlos Hott Siebert Airport|-40.611|-73.061|4|medium|1
SCLL|VLR|Vallenar|CL|CL-AT|Vallenar Airport|-28.596|-70.756|9|medium|0
SCLR||Chaiten|CL|CL-LL|Los Alerces Airport|-42.781|-72.645|6|small|0
SCMK||Melinka|CL|CL-AI|Melinka Airport|-43.895|-73.739|4|small|0
SCNT|PNT|Puerto Natales|CL|CL-MA|Lieutenant Julio Gallardo Airport|-51.671|-72.529|3|medium|1
SCON||Quellon|CL|CL-LL|Quellón Airport|-43.137|-73.635|3|small|0
SCPF||Puerto Montt|CL|CL-LL|Marcel Marchant Airport|-41.456|-72.919|99|small|0
SCPQ|MHC|Dalcahue|CL|CL-LL|Mocopulli Airport|-42.340|-73.716|4|small|1
SCQP|ZCO|Temuco|CL|CL-AR|La Araucanía International Airport|-38.926|-72.651|6|large|1
SCRA|CNR|Chañaral|CL|CL-AT|Chañaral Airport|-26.332|-70.607|9|medium|0
SCRD|VAP|Viña Del Mar|CL|CL-VS|Rodelillo Airport|-33.068|-71.558|6|small|0
SCRG|QRC|Rancagua|CL|CL-LI|La Independencia Airport|-34.174|-70.776|4|medium|0
SCRM|TNM|Villa Las Estrellas|AQ|AQ-U-A|Teniente Rodolfo Marsh Martin Airport|-62.191|-58.987|1|small|0
SCSE|LSC|La Serena-Coquimbo|CL|CL-CO|La Florida Airport|-29.916|-71.200|2|medium|1
SCSN||Santo Domingo|CL|CL-VS|Santo Domingo Airport|-33.656|-71.614|4|small|0
SCTB||Santiago|CL|CL-RM|Eulogio Sánchez Airport|-33.456|-70.547|6|small|0
SCTC|PZS|Temuco|CL|CL-AR|Maquehue Airport|-38.767|-72.637|3|medium|0
SCTE|PMC|Puerto Montt|CL|CL-LL|El Tepual International Airport|-41.443|-73.094|1|large|1
SCTN|WCH|Chaitén|CL|CL-LL|Nuevo Chaitén Airport|-42.782|-72.835|4|medium|0
SCVD|ZAL|Valdivia|CL|CL-LR|Pichoy Airport|-39.650|-73.086|3|medium|1
SCVM|KNA|Viña del Mar|CL|CL-VS|Viña del Mar Airport|-32.950|-71.479|4|medium|0
SEAM|ATF|Ambato|EC|EC-T|Chachoán Regional Airport|-1.212|-78.575|5|medium|0
SECA|LOH|La Toma (Catamayo)|EC|EC-L|Ciudad de Catamayo Airport|-3.996|-79.372|3|small|1
SECO|OCC|Coca|EC|EC-D|Francisco de Orellana Airport|-0.457|-76.990|3|medium|1
SECU|CUE|Cuenca|EC|EC-A|Mariscal Lamar Airport|-2.889|-78.984|3|medium|1
SEES||Quito|EC|EC-P|Endesa Heliport|-0.289|-78.541|9|heliport|0
SEGS|GPS|Isla Baltra|EC|EC-W|Seymour Galapagos Ecological Airport|-0.454|-90.266|1|medium|1
SEGU|GYE|Guayaquil|EC|EC-G|José Joaquín de Olmedo International Airport|-2.157|-79.884|3|large|1
SEGZ||Santiago|EC|EC-S|Gualaquiza Airport|-3.423|-78.567|4|small|0
SEJD|TNW|Ahuano|EC|EC-N|Jumandy Airport|-1.060|-77.581|4|medium|0
SELT|LTX|Latacunga|EC|EC-X|Cotopaxi International Airport|-0.907|-78.616|4|medium|1
SEMA|MRR|Macará|EC|EC-L|Jose Maria Velasco Ibarra Airport|-4.378|-79.941|9|medium|0
SEMC|XMS|Macas|EC|EC-S|Coronel E Carvajal Airport|-2.299|-78.121|4|medium|1
SEMT|MEC|Manta|EC|EC-M|Eloy Alfaro International Airport|-0.946|-80.679|3|medium|1
SENL|LGQ|Lago Agrio|EC|EC-U|Nueva Loja Airport|0.093|-76.868|4|small|0
SEPA|PTZ|Morona Santiago|EC|EC-S|Centro Paatin Airstrip|-2.247|-77.713|9|small|0
SEQM|UIO|Quito|EC|EC-P|Mariscal Sucre International Airport|-0.125|-78.354|1|large|1
SERB||Riobamba|EC|EC-H|Chimborazo Airport|-1.653|-78.656|4|small|0
SERO|ETR|Santa Rosa|EC|EC-O|Santa Rosa - Artillery Colonel Victor Larrea International Airport|-3.442|-79.997|5|medium|1
SESA|SNC|Salinas/La Libertad|EC|EC-25|General Ulpiano Paez International Airport|-2.210|-80.985|4|large|1
SESD||Santo Domingo de Los Colorades|EC|EC-26|Santo Domingo de Los Colorados Airport|-0.248|-79.209|4|small|0
SESM|PTZ|Shell Mera|EC|EC-Y|Rio Amazonas Airport|-1.505|-78.063|3|small|0
SEST|SCY|Puerto Baquerizo Moreno|EC|EC-W|San Cristóbal Airport|-0.910|-89.617|4|small|1
SETI|TPN|Tiputini|EC|EC-D|Tiputini Airport|-0.776|-75.526|9|small|0
SETN|ESM|Tachina|EC|EC-E|Carlos Concha Torres International Airport|0.979|-79.627|3|large|1
SETU|TUA|Tulcán|EC|EC-C|Lieutenant Colonel Luis A. Mantilla International Airport|0.810|-77.708|7|medium|1
SFAL|PSY|Stanley|FK|FK-U-A|Port Stanley Airport|-51.686|-57.778|4|small|1
SGAS|ASU|Asunción|PY|PY-11|Silvio Pettirossi International Airport|-25.240|-57.519|2|large|1
SGCO|CIO|Concepción|PY|PY-1|Lieutenant Colonel Carmelo Peralta National Airport|-23.442|-57.427|3|medium|0
SGEN|ENO|Encarnación|PY|PY-7|Teniente Ramon A. Ayub Gonzalez International Airport|-27.228|-55.838|6|large|1
SGES|AGT|Ciudad del Este|PY|PY-10|Guaraní International Airport|-25.456|-54.844|6|large|1
SGGR||Salto del Guaira|PY|PY-14|Saltos del Guairá Airport|-24.032|-54.351|3|medium|0
SGLV|PCJ|Puerto La Victoria|PY|PY-1|Puerto La Victoria Airport|-22.296|-57.870|3|small|0
SGME|ESG|Mariscal Estigarribia|PY|PY-19|Dr. Luis María Argaña International Airport|-22.046|-60.622|2|medium|0
SGOV||Coronel Oviedo|PY|PY-5|Coronel Oviedo National Airport|-25.517|-56.407|5|medium|0
SGPC||Pozo Colorado|PY|PY-15|Pozo Colorado Airport|-23.499|-58.786|3|small|0
SGPI|PIL|Pilar|PY|PY-12|Don Carlos Miguel Gimenez Airport|-26.882|-58.318|4|medium|0
SGPJ|PJC|Pedro Juan Caballero|PY|PY-13|Dr. Augusto Roberto Fuster International Airport|-22.641|-55.830|6|medium|0
SGSP||San Pedro del Ycuamandiyu|PY|PY-2|San Pedro de Ycuamanindeyu National Airport|-24.027|-57.023|4|small|0
SKAR|AXM|Armenia|CO|CO-QUI|El Eden Airport|4.453|-75.766|5|medium|1
SKAS|PUU|Puerto Asís|CO|CO-PUT|Tres De Mayo Airport|0.505|-76.501|3|medium|1
SKBG|BGA|Bucaramanga|CO|CO-SAN|Palonegro Airport|7.127|-73.185|3|medium|1
SKBO|BOG|Bogota|CO|CO-DC|El Dorado International Airport|4.702|-74.147|0|large|1
SKBQ|BAQ|Barranquilla|CO|CO-ATL|Ernesto Cortissoz International Airport|10.890|-74.781|1|large|1
SKBU|BUN|Buenaventura|CO|CO-VAC|Gerardo Tobar López Airport|3.820|-76.990|9|medium|1
SKCC|CUC|Cúcuta|CO|CO-NSA|Camilo Daza International Airport|7.928|-72.511|6|medium|1
SKCG|CTG|Cartagena|CO|CO-BOL|Rafael Nuñez International Airport|10.442|-75.513|3|large|1
SKCL|CLO|Cali|CO|CO-VAC|Alfonso Bonilla Aragon International Airport|3.543|-76.382|2|large|1
SKEJ|EJA|Barrancabermeja|CO|CO-SAN|Yariguíes Airport|7.024|-73.807|4|medium|1
SKGI|GIR|Girardot|CO|CO-CUN|Santiago Vila Airport|4.276|-74.797|4|medium|0
SKGP|GPI|Guapi|CO|CO-CAU|Guapi Airport|2.570|-77.898|3|medium|1
SKIB|IBE|Ibagué|CO|CO-TOL|Perales Airport|4.422|-75.133|4|medium|1
SKIP|IPI|Ipiales|CO|CO-NAR|San Luis Airport|0.862|-77.672|4|medium|1
SKLC|APO|Carepa|CO|CO-ANT|Antonio Roldán Betancur Airport|7.812|-76.716|2|medium|1
SKLT|LET|Leticia|CO|CO-AMA|Alfredo Vásquez Cobo International Airport|-4.191|-69.942|4|medium|1
SKMD|EOH|Medellín|CO|CO-ANT|Enrique Olaya Herrera Airport|6.220|-75.591|6|medium|1
SKMR|MTR|Montería|CO|CO-COR|Los Garzones Airport|8.824|-75.826|3|medium|1
SKMZ|MZL|Manizales|CO|CO-CAL|La Nubia Airport|5.030|-75.465|5|medium|1
SKNV|NVA|Neiva|CO|CO-HUI|Benito Salas Airport|2.950|-75.294|3|medium|1
SKPC|PCR|Puerto Carreño|CO|CO-VID|German Olano Airport|6.185|-67.493|4|medium|1
SKPE|PEI|Pereira|CO|CO-RIS|Matecaña International Airport|4.813|-75.740|4|medium|1
SKPP|PPN|Popayán|CO|CO-CAU|Guillermo León Valencia Airport|2.454|-76.609|9|medium|1
SKPS|PSO|Chachagüí|CO|CO-NAR|Antonio Nariño Airport|1.397|-77.291|3|medium|1
SKPV|PVA|Providencia|CO|CO-SAP|El Embrujo Airport|13.357|-81.358|4|medium|1
SKRG|MDE|Medellín|CO|CO-ANT|Jose Maria Córdova International Airport|6.165|-75.423|3|large|1
SKRH|RCH|Riohacha|CO|CO-LAG|Almirante Padilla Airport|11.526|-72.926|3|medium|1
SKSA|RVE|Saravena|CO|CO-ARA|Los Colonizadores Airport|6.952|-71.857|4|small|1
SKSJ|SJE|San José Del Guaviare|CO|CO-GUV|Jorge E. Gonzalez Torres Airport|2.580|-72.639|9|medium|1
SKSM|SMR|Santa Marta|CO|CO-MAG|Simón Bolívar International Airport|11.120|-74.231|4|medium|1
SKSP|ADZ|San Andrés|CO|CO-SAP|Gustavo Rojas Pinilla International Airport|12.584|-81.711|2|large|1
SKSV|SVI|San Vicente Del Caguán|CO|CO-CAQ|Eduardo Falla Solano Airport|2.152|-74.766|4|medium|1
SKTM|TME|Tame|CO|CO-ARA|Gustavo Vargas Airport|6.451|-71.760|5|medium|1
SKUC|AUC|Arauca|CO|CO-ARA|Santiago Perez Airport|7.069|-70.737|3|medium|1
SKUI|UIB|Quibdó|CO|CO-CHO|El Caraño Airport|5.691|-76.641|3|medium|1
SKVP|VUP|Valledupar|CO|CO-CES|Alfonso López Pumarejo Airport|10.435|-73.249|3|medium|1
SKVV|VVC|Villavicencio|CO|CO-MET|Vanguardia Airport|4.168|-73.614|4|medium|1
SKYP|EYP|Yopal|CO|CO-CAS|El Alcaravan - Yopal Airport|5.319|-72.384|3|medium|1
SLAG|MHW|El Bañado|BO|BO-H|Monteagudo Airport|-19.827|-63.961|6|small|0
SLAL|SRE|Sucre|BO|BO-H|Alcantarí International Airport|-19.247|-65.150|4|large|1
SLAP|APB|Apolo|BO|BO-L|Apolo Airport|-14.736|-68.412|9|small|0
SLAS|ASC|Ascensión de Guarayos|BO|BO-S|Ascención de Guarayos Airport|-15.933|-63.156|9|small|0
SLBJ|BJO|Bermejo|BO|BO-T|Bermejo Airport|-22.773|-64.313|6|medium|0
SLCA|CAM|Camiri|BO|BO-S|Camiri Airport|-20.007|-63.528|3|small|0
SLCB|CBB|Cochabamba|BO|BO-C|Jorge Wilsterman International Airport|-17.421|-66.177|2|large|1
SLCN||Charaña|BO|BO-L|Charaña Airport|-17.595|-69.433|9|small|0
SLCO|CIJ|Cobija|BO|BO-N|Capitán Aníbal Arab Airport|-11.039|-68.783|1|medium|1
SLCP|CEP|Concepción|BO|BO-S|Concepción Airport|-16.143|-62.027|3|small|0
SLET|SRZ|Santa Cruz|BO|BO-S|El Trompillo Airport|-17.812|-63.172|5|medium|1
SLGM|GYA|Guayaramerín|BO|BO-B|Guayaramerín Airport|-10.889|-65.381|6|medium|1
SLGY|GYA|Guayaramerín|BO|BO-B|Capitán de Av. Emilio Beltrán Airport|-10.820|-65.346|9|small|0
SLJE|SJS|San José de Chiquitos|BO|BO-S|San José De Chiquitos Airport|-17.831|-60.743|3|small|0
SLJO|SJB|San Joaquín|BO|BO-B|San Joaquín Airport|-13.067|-64.675|4|small|0
SLJV|SJV|San Javier|BO|BO-S|San Javier Airport|-16.271|-62.470|9|small|0
SLLP|LPB|La Paz / El Alto|BO|BO-L|El Alto International Airport|-16.510|-68.189|1|large|1
SLMG|MGD|Magdalena|BO|BO-B|Magdalena Airport|-13.261|-64.061|3|small|0
SLOR|ORU|Oruro|BO|BO-O|Juan Mendoza International Airport|-17.956|-67.076|3|large|1
SLPO|POI|Potosí|BO|BO-P|Capitan Nicolas Rojas Airport|-19.543|-65.724|3|medium|0
SLPS|PSZ|Puerto Suárez|BO|BO-S|Capitán Av. Salvador Ogaya G. airport|-18.975|-57.821|1|medium|1
SLRA|SRD|San Ramón / Mamoré|BO|BO-B|San Ramón Airport|-13.264|-64.604|6|small|0
SLRB|RBO|Roboré|BO|BO-S|Roboré Airport|-18.328|-59.765|3|small|0
SLRI|RIB|Riberalta|BO|BO-B|Capitán Av. Selin Zeitun Lopez Airport|-11.009|-66.075|2|medium|1
SLRQ|RBQ|Rurrenabaque|BO|BO-B|Rurrenabaque Airport|-14.428|-67.497|5|small|1
SLRY|REY|Reyes|BO|BO-B|Reyes Airport|-14.304|-67.353|3|small|0
SLSA|SBL|Santa Ana del Yacuma|BO|BO-B|Santa Ana Del Yacuma Airport|-13.762|-65.435|2|medium|0
SLSB|SRJ|San Borja|BO|BO-B|Capitán Av. German Quiroga G. Airport|-14.859|-66.738|9|small|0
SLSI|SNG|San Ignacio de Velasco|BO|BO-S|Capitán Av. Juan Cochamanidis S. Airport|-16.387|-60.962|3|small|0
SLSM|SNM|San Ignacio de Moxos|BO|BO-B|San Ignacio de Moxos Airport|-14.966|-65.634|9|small|0
SLSR|SRB|Santa Rosa|BO|BO-B|Santa Rosa de Yacuma Airport|-14.073|-66.787|6|small|0
SLSU||Sucre|BO|BO-H|Juana Azurduy de Padilla Air Force Base|-19.007|-65.289|5|medium|0
SLSV||San Ignacio de Velasco|BO|BO-S|San Ignacio de Velasco Airport|-16.401|-61.045|7|medium|0
SLTI|MQK|San Matías|BO|BO-S|San Matías Airport|-16.339|-58.402|6|small|0
SLTJ|TJA|Tarija|BO|BO-T|Capitan Oriel Lea Plaza Airport|-21.556|-64.701|2|medium|1
SLTR|TDD|Trinidad|BO|BO-B|Teniente Av. Jorge Henrich Arauz Airport|-14.819|-64.918|3|medium|1
SLUY|UYU|Quijarro|BO|BO-P|Joya Andina International Airport|-20.441|-66.858|6|large|1
SLVG|VAH|Vallegrande|BO|BO-S|Capitán Av. Vidal Villagomez Toledo Airport|-18.483|-64.099|3|small|0
SLVM|VLM|Villamontes|BO|BO-T|Teniente Coronel Rafael Pabón Airport|-21.255|-63.406|3|medium|0
SLVR|VVI|Santa Cruz|BO|BO-S|Viru Viru International Airport|-17.645|-63.135|0|large|1
SLYA|BYC|Yacuíba|BO|BO-T|Yacuiba Airport|-21.961|-63.652|4|medium|0
SMJP|PBM|Paramaribo|SR|SR-PR|Johan Adolf Pengel International Airport|5.453|-55.188|2|large|1
SMZO|ORG|Paramaribo|SR|SR-PM|Zorg en Hoop Airport|5.811|-55.192|6|small|1
SOCA|CAY|Matoury|GF|GF-CY|Cayenne – Félix Eboué Airport|4.820|-52.361|1|large|1
SOOM|LDX|Saint-Laurent-du-Maroni|GF|GF-SL|Saint-Laurent-du-Maroni Airport|5.482|-54.035|3|medium|1
SPAY|AYX|Atalaya|PE|PE-UCA|Teniente General Gerardo Pérez Pinedo Airport|-10.729|-73.767|9|medium|0
SPCL|PCL|Pucallpa|PE|PE-UCA|Cap FAP David Abenzur Rengifo International Airport|-8.378|-74.574|3|large|1
SPEO|CHM|Chimbote|PE|PE-ANC|FAP Lieutenant Jaime Andres de Montreuil Morales Airport|-9.150|-78.524|3|medium|1
SPGM|TGI|Tingo Maria|PE|PE-HUC|Tingo Maria Airport|-9.290|-76.005|3|small|0
SPHI|CIX|Chiclayo|PE|PE-LAM|Capitán FAP José A. Quiñones González International Airport|-6.789|-79.828|3|large|1
SPHO|AYP|Ayacucho|PE|PE-AYA|Air Force Colonel Alfredo Mendivil Duarte Airport|-13.155|-74.204|3|medium|1
SPHY|ANS|Andahuaylas|PE|PE-APU|Andahuaylas Airport|-13.706|-73.350|4|small|1
SPHZ|ATA|Anta|PE|PE-ANC|Comandante FAP German Arias Graziani Airport|-9.347|-77.598|9|medium|0
SPJA|RIJ|Rioja|PE|PE-SAM|Juan Simons Vela Airport|-6.068|-77.160|9|medium|0
SPJC|LIM|Lima|PE|PE-LIM|Jorge Chávez International Airport|-12.022|-77.114|0|large|1
SPJE|JAE|Jaén|PE|PE-CAJ|Shumba Airport|-5.592|-78.774|3|medium|1
SPJI|JJI|Juanjuí|PE|PE-SAM|Juanjui Airport|-7.169|-76.729|5|medium|0
SPJJ|JAU|Jauja|PE|PE-JUN|Francisco Carle Airport|-11.783|-75.473|3|medium|1
SPJL|JUL|Juliaca|PE|PE-PUN|Inca Manco Capac International Airport|-15.468|-70.157|3|large|1
SPJN|SJA|San Juan de Marcona|PE|PE-ICA|San Juan de Marcona Airport|-15.358|-75.135|9|small|0
SPJR|CJA|Cajamarca|PE|PE-CAJ|Mayor General FAP Armando Revoredo Iglesias Airport|-7.139|-78.489|3|medium|1
SPLO|ILQ|Ilo|PE|PE-MOQ|General Jorge Fernandez Maldon Airport|-17.695|-71.344|4|medium|1
SPME|TBP|Tumbes|PE|PE-TUM|Captain Pedro Canga Rodríguez International Airport|-3.552|-80.381|2|medium|1
SPMS|YMS|Yurimaguas|PE|PE-LOR|Moises Benzaquen Rengifo Airport|-5.894|-76.118|5|medium|1
SPNC|HUU|Huánuco|PE|PE-HUC|Alferez Fap David Figueroa Fernandini Airport|-9.879|-76.205|4|medium|1
SPPY|CHH|Chachapoyas|PE|PE-AMA|Chachapoyas Airport|-6.202|-77.856|4|medium|1
SPQT|IQT|Iquitos|PE|PE-LOR|Coronel FAP Francisco Secada Vignetta International Airport|-3.785|-73.309|1|large|1
SPQU|AQP|Arequipa|PE|PE-ARE|Rodríguez Ballón International Airport|-16.341|-71.569|3|large|1
SPRU|TRU|Trujillo|PE|PE-LAL|Capitán FAP Carlos Martínez de Pinillos International Airport|-8.082|-79.109|2|large|1
SPSO|PIO|Pisco|PE|PE-ICA|Captain Renán Elías Olivera International Airport|-13.745|-76.220|3|large|0
SPST|TPP|Tarapoto|PE|PE-SAM|Cadete FAP Guillermo Del Castillo Paredes Airport|-6.509|-76.373|1|medium|1
SPTN|TCQ|Tacna|PE|PE-TAC|Coronel FAP Carlos Ciriani Santa Rosa International Airport|-18.053|-70.276|5|medium|1
SPTU|PEM|Puerto Maldonado|PE|PE-MDD|Padre Aldamiz International Airport|-12.614|-69.229|3|medium|1
SPUR|PIU|Piura|PE|PE-PIU|PAF Captain Guillermo Concha Iberico International Airport|-5.206|-80.616|9|medium|1
SPYL|TYL|Talara|PE|PE-PIU|Captain Victor Montes Arias International Airport|-4.577|-81.254|3|medium|1
SPZA|NZC|Nazca|PE|PE-ICA|Maria Reiche Neuman Airport|-14.854|-74.962|4|medium|1
SPZO|CUZ|Cusco|PE|PE-CUS|Alejandro Velasco Astete International Airport|-13.536|-71.939|2|large|1
SUAA||Montevideo|UY|UY-MO|Ángel S. Adami International Airport|-34.789|-56.265|6|medium|0
SUAG|ATI|Artigas|UY|UY-AR|Artigas International Airport|-30.401|-56.508|4|small|0
SUCA|CYR|Colonia del Sacramento|UY|UY-CO|Colonia Laguna de Los Patos International Airport|-34.456|-57.771|6|small|0
SUCM||Carmelo|UY|UY-CO|Zagarzazú International Airport|-33.966|-58.325|6|small|0
SUDU|DZO|Durazno|UY|UY-DU|Santa Bernardina International Airport|-33.359|-56.499|3|medium|0
SULS|PDP|Punta del Este|UY|UY-MA|Capitan Corbeta CA Curbelo International Airport|-34.855|-55.094|2|medium|1
SUME||Mercedes|UY|UY-RN|Ricardo Detomasi Airport|-33.249|-58.074|9|small|0
SUMO|MLZ|Melo|UY|UY-CL|Cerro Largo International Airport|-32.338|-54.217|9|small|0
SUMU|MVD|Ciudad de la Costa|UY|UY-CA|Carrasco General Cesáreo L. Berisso International Airport|-34.836|-56.026|3|large|1
SUPE||Maldonado|UY|UY-MA|El Jagüel / Punta del Este Airport|-34.911|-54.920|9|small|0
SUPU|PDU|Paysandú|UY|UY-PA|Tydeo Larre Borges Airport|-32.363|-58.062|3|medium|0
SURV|RVY|Rivera/Santana do Livramento|UY|UY-RV|Pres. Gral. Óscar D. Gestido Binational Airport|-30.975|-55.476|4|medium|1
SUSO|STY|Salto|UY|UY-SA|Nueva Hesperides International Airport|-31.438|-57.985|3|medium|0
SUTB|TAW|Tacuarembo|UY|UY-TA|Tacuarembo Airport|-31.749|-55.926|3|small|0
SUTR|TYT|Treinta y Tres|UY|UY-TT|Treinta y Tres Airport|-33.196|-54.347|9|small|0
SVAC|AGV|Acarigua|VE|VE-P|Oswaldo Guevara Mujica Airport|9.553|-69.238|4|medium|0
SVBC|BLA|Barcelona|VE|VE-B|General José Antonio Anzoategui International Airport|10.111|-64.692|3|large|1
SVBI|BNS|Barinas|VE|VE-E|Barinas Airport|8.615|-70.214|4|medium|1
SVBL|||VE|VE-D|El Libertador Airbase|10.183|-67.557|6|medium|0
SVBM|BRM|Barquisimeto|VE|VE-K|Jacinto Lara International Airport|10.043|-69.359|3|large|1
SVBS|MYC|Maracay|VE|VE-D|Escuela Mariscal Sucre Airport|10.250|-67.649|5|medium|0
SVCB|CBL|Ciudad Bolivar|VE|VE-F|General Tomas de Heres Airport|8.122|-63.537|2|medium|0
SVCJ||San Carlos|VE|VE-H|San Carlos Airport|9.648|-68.575|4|small|0
SVCL|CLZ|Guarico|VE|VE-J|Calabozo Airport|8.925|-67.417|4|medium|0
SVCN|CAJ|Canaima|VE|VE-F|Canaima Airport|6.232|-62.855|3|medium|1
SVCP|CUP|Carúpano|VE|VE-R|General Francisco Bermúdez Airport|10.660|-63.262|4|medium|1
SVCR|CZE|Coro|VE|VE-I|José Leonardo Chirinos Airport|11.415|-69.681|3|medium|1
SVCS||Charallave|VE|VE-M|Caracas Óscar Machado Zuloaga International Airport|10.287|-66.816|5|medium|0
SVCU|CUM|Cumaná|VE|VE-R|Antonio José de Sucre Airport|10.450|-64.130|5|medium|1
SVCZ||Carrizal|VE|VE-J|Captain Manuel Ríos Air Base|9.373|-66.923|3|small|0
SVFM||Caracas|VE|VE-M|Generalissimo Francisco de Miranda Air Base|10.485|-66.844|6|medium|0
SVGD|GDO|Guasdualito|VE|VE-C|Guasdualito Airport|7.211|-70.756|6|medium|0
SVGI|GUI||VE|VE-R|Guiria Airport|10.574|-62.313|4|medium|0
SVGU|GUQ|Guanare|VE|VE-P|Guanare Airport|9.027|-69.755|3|medium|0
SVHG|HGE|Higuerote|VE|VE-M|Higuerote Airport|10.462|-66.093|4|small|0
SVJC|LSP|Paraguaná|VE|VE-I|Josefa Camejo International Airport|11.781|-70.151|4|medium|1
SVJM||San Juan de los Morros|VE|VE-J|San Juan de Los Morros Airport|9.907|-67.380|5|medium|0
SVLF|LFR||VE|VE-S|La Fria Airport|8.239|-72.271|5|medium|0
SVLO||Isla La Orchila|VE|VE-W|La Orchila Airport|11.808|-66.181|3|medium|0
SVMC|MAR|Maracaibo|VE|VE-V|La Chinita International Airport|10.558|-71.729|2|large|1
SVMD|MRD|Mérida|VE|VE-L|Alberto Carnevalli Airport|8.582|-71.161|3|medium|0
SVMG|PMV|Isla Margarita|VE|VE-O|Del Caribe Santiago Mariño International Airport|10.913|-63.967|4|large|1
SVMI|CCS|Maiquetía|VE|VE-X|Maiquetía Simón Bolívar International Airport|10.602|-66.991|0|large|1
SVMN||Mene Grande|VE|VE-V|Mene Grande Airport|9.806|-70.896|3|small|0
SVMP||Ocumare del Tuy|VE|VE-M|Metropolitano International Airport|10.133|-66.788|9|medium|0
SVMT|MUN|Maturín|VE|VE-N|José Tadeo Monagas International Airport|9.749|-63.153|3|medium|1
SVPA|PYH|Puerto Ayacucho|VE|VE-Z|Cacique Aramare Airport|5.620|-67.606|1|medium|0
SVPC|PBL|Puerto Cabello|VE|VE-G|General Bartolome Salom International Airport|10.480|-68.073|4|medium|0
SVPM|SCI|San Cristóbal|VE|VE-S|Paramillo Airport|7.801|-72.203|6|medium|0
SVPR|PZO|Guyana City|VE|VE-F|General Manuel Carlos Piar International Airport|8.289|-62.760|4|large|1
SVSA|SVZ|San Antonio del Tachira|VE|VE-S|Juan Vicente Gómez International Airport|7.841|-72.440|2|medium|1
SVSE|SNV|Santa Elena de Uairén|VE|VE-F|Santa Elena de Uairén Airport|4.555|-61.145|3|medium|1
SVSO|STD|Santo Domingo|VE|VE-S|Mayor Buenaventura Vivas International Airport|7.565|-72.035|5|medium|1
SVSP|SNF|San Felipe|VE|VE-U|Sub Teniente Nestor Arias Airport|10.279|-68.755|4|medium|0
SVSR|SFD|San Fernando de Apure|VE|VE-C|San Fernando de Apure Las Flecheras National Airport|7.883|-67.444|3|medium|0
SVST|SOM|El Tigre|VE|VE-B|San Tomé Airport|8.945|-64.151|4|medium|1
SVSZ|STB|San Carlos del Zulia|VE|VE-V|Miguel Urdaneta Fernández Airport|8.975|-71.943|4|medium|0
SVTM|TMO||VE|VE-F|Tumeremo Airport|7.249|-61.529|9|medium|0
SVVA|VLN|Valencia|VE|VE-G|Arturo Michelena International Airport|10.150|-67.928|3|large|1
SVVG|VIG|El Vigía|VE|VE-L|Juan Pablo Pérez Alfonso Airport|8.624|-71.673|5|medium|1
SVVL|VLV|Valera|VE|VE-T|Dr. Antonio Nicolás Briceño Airport|9.340|-70.584|4|medium|1
SVVP|VDP||VE|VE-J|Valle de La Pascua Airport|9.222|-65.994|4|medium|0
SWBC|BAZ|Barcelos|BR|BR-AM|Barcelos Airport|-0.981|-62.919|9|small|1
SYCJ|GEO|Georgetown|GY|GY-DE|Cheddi Jagan International Airport|6.499|-58.254|1|large|1
SYEC|OGL|Ogle|GY|GY-DE|Eugene F. Correia International Airport|6.806|-58.108|5|medium|1
SYKM|KAR|Kamarang|GY|GY-CU|Kamarang Airport|5.865|-60.614|3|small|0
SYLT|LTM|Lethem|GY|GY-UT|Lethem Airport|3.373|-59.789|4|medium|1
SYMB|USI|Mabaruma|GY|GY-BA|Mabaruma Airport|8.200|-59.778|3|small|0
TAPA|ANU|Osbourn|AG|AG-03|V. C. Bird International Airport|17.137|-61.793|3|large|1
TBPB|BGI|Bridgetown|BB|BB-01|Grantley Adams International Airport|13.075|-59.491|2|large|1
TBPO|||BB|BB-08|Bridgetown Heliport|13.096|-59.619|9|heliport|0
TDCF|DCF|Canefield|DM|DM-10|Canefield Airport|15.337|-61.392|5|medium|1
TDPD|DOM|Marigot|DM|DM-02|Douglas-Charles Airport|15.547|-61.301|3|medium|1
TFFF|FDF|Fort-de-France|MQ|MQ-U-A|Martinique Aimé Césaire International Airport|14.591|-61.003|3|large|1
TFFJ|SBH|Gustavia|BL|BL-U-A|St. Jean Airport|17.904|-62.843|5|medium|1
TFFR|PTP|Pointe-à-Pitre|GP|GP-U-A|Maryse Condé International Airport|16.265|-61.533|1|large|1
TGPY|GND|Saint George's|GD|GD-GE|Maurice Bishop International Airport|12.004|-61.785|1|large|1
TIST|STT|Charlotte Amalie|VI|VI-ST|Cyril E. King Airport|18.337|-64.973|3|large|1
TISX|STX|Christiansted|VI|VI-SC|Henry E. Rohlsen Airport|17.701|-64.803|3|medium|1
TJBQ|BQN|Aguadilla|PR|PR-U-A|Rafael Hernández International Airport|18.495|-67.129|3|medium|1
TJIG|SIG|San Juan|PR|PR-U-A|Fernando Luis Ribas Dominicci Airport|18.457|-66.098|6|medium|1
TJMZ|MAZ|Mayaguez|PR|PR-U-A|Eugenio Maria De Hostos Airport|18.256|-67.148|5|medium|1
TJPS|PSE|Ponce|PR|PR-U-A|Mercedita International Airport|18.008|-66.563|3|medium|1
TJRV|NRR|Ceiba|PR|PR-U-A|José Aponte de la Torre Airport|18.247|-65.640|4|medium|1
TJSJ|SJU|San Juan|PR|PR-U-A|Luis Munoz Marin International Airport|18.439|-66.002|0|large|1
TKPK|SKB|Basseterre|KN|KN-U-A|Robert L. Bradshaw International Airport|17.311|-62.719|5|large|1
TKPN|NEV|Charlestown|KN|KN-U-A|Vance W. Amory International Airport|17.206|-62.590|6|medium|1
TLPC|SLU|Castries|LC|LC-02|George F. L. Charles Airport|14.020|-60.993|4|medium|1
TLPL|UVF|Vieux Fort|LC|LC-11|Hewanorra International Airport|13.733|-60.953|3|large|1
TNCA|AUA|Oranjestad|AW|AW-U-A|Queen Beatrix International Airport|12.501|-70.014|3|large|1
TNCB|BON|Kralendijk|BQ|BQ-BO|Flamingo International Airport|12.131|-68.269|3|large|1
TNCC|CUR|Willemstad|CW|CW-U-A|Hato International Airport|12.189|-68.960|2|large|1
TNCE|EUX|Oranjestad|BQ|BQ-SE|F. D. Roosevelt Airport|17.497|-62.979|3|medium|1
TNCM|SXM|Sint Maarten|SX|SX-U-A|Princess Juliana International Airport|18.041|-63.109|2|large|1
TQPF|AXA|The Valley|AI|AI-U-A|Clayton J. Lloyd International Airport|18.205|-63.054|6|medium|1
TRPG|MNI|Gerald's Park|MS|MS-SP|John A. Osborne Airport|16.792|-62.193|3|large|1
TTCP|TAB|Scarborough|TT|TT-TOB|A.N.R. Robinson International Airport|11.150|-60.831|4|large|1
TTPP|POS|Port of Spain|TT|TT-TUP|Piarco International Airport|10.595|-61.338|2|large|1
TUPJ|EIS|Beef Island|VG|VG-U-A|Terrance B. Lettsome International Airport|18.445|-64.542|4|large|1
TVSA|SVD|Kingstown|VC|VC-04|Argyle International Airport|13.160|-61.149|3|large|1
TVSC|CIW|Canouan|VC|VC-06|Canouan Airport|12.699|-61.342|4|medium|1
TVSM|MQS|Lovell|VC|VC-06|Mustique Airport|12.888|-61.180|5|medium|1
TXKF|BDA|Hamilton|BM|BM-U-A|L.F. Wade International Airport|32.364|-64.678|0|large|1
UAAA|ALA|Almaty|KZ|KZ-ALA|Almaty International Airport|43.354|77.043|2|large|1
UAAH|BXH|Balkhash|KZ|KZ-KAR|Balkhash Airport|46.894|75.005|1|medium|1
UAAT|TDK|Taldykorgan|KZ|KZ-JET|Taldykorgan Airport|45.123|78.443|2|medium|1
UACC|NQZ|Astana|KZ|KZ-AST|Nursultan Nazarbayev International Airport|51.027|71.467|1|large|1
UACK|KOV|Kokshetau|KZ|KZ-AKM|Kokshetau International Airport|53.329|69.595|3|large|1
UACP|PPK|Petropavl|KZ|KZ-SEV|Petropavl International Airport|54.776|69.187|2|large|1
UADD|DMB|Taraz|KZ|KZ-ZHA|Taraz International Airport|42.854|71.304|2|large|1
UAII|CIT|Shymkent|KZ|KZ-YUZ|Shymkent International Airport|42.365|69.476|3|large|1
UAIT|HSA|Turkıstan|KZ|KZ-YUZ|Hazrat Sultan International Airport|43.311|68.550|3|large|1
UAKD|DZN|Zhezkazgan|KZ|KZ-ULY|Zhezkazgan National Airport|47.709|67.738|2|large|1
UAKK|KGF|Karaganda|KZ|KZ-KAR|Sary-Arka Airport|49.671|73.334|3|large|1
UAOO|KZO|Kyzylorda|KZ|KZ-KZY|Korkyt Ata International Airport|44.707|65.592|0|large|1
UARR|URA|Uralsk|KZ|KZ-ZAP|Manshuk Mametova International Airport|51.152|51.544|2|large|1
UASK|UKK|Ust-Kamenogorsk (Oskemen)|KZ|KZ-VOS|Oskemen International Airport|50.035|82.496|1|large|1
UASP|PWQ|Pavlodar|KZ|KZ-PAV|Pavlodar International Airport|52.195|77.073|2|large|1
UASS|PLX|Semey|KZ|KZ-ABA|Semei International Airport|50.351|80.234|3|large|1
UATA||Aralsk|KZ|KZ-KZY|Aralsk Airport|46.830|61.612|9|small|0
UATE|SCO|Aktau|KZ|KZ-MAN|Aktau International Airport|43.860|51.091|2|large|1
UATG|GUW|Atyrau|KZ|KZ-ATY|Atyrau International Airport|47.121|51.820|1|large|1
UATT|AKX|Aktobe|KZ|KZ-AKT|Aktobe International Airport|50.248|57.204|3|large|1
UAUU|KSN|Kostanay|KZ|KZ-KUS|Kostanay International Airport|53.207|63.550|1|large|1
UBBB|GYD|Baku|AZ|AZ-BA|Heydar Aliyev International Airport|40.473|50.051|0|large|1
UBBF|FZL|Fuzuli|AZ|AZ-FUZ|Fuzuli International Airport|39.595|47.196|4|small|0
UBBG|GNJ|Ganja|AZ|AZ-GA|Ganja International Airport|40.739|46.320|4|large|1
UBBL|LLK|Lankaran|AZ|AZ-LA|Lankaran International Airport|38.758|48.807|3|small|1
UBBN|NAJ|Nakhchivan|AZ|AZ-NX|Nakhchivan International Airport|39.189|45.458|3|large|1
UBBQ|GBB|Gabala|AZ|AZ-QAB|Gabala International Airport|40.809|47.725|4|medium|1
UBBY|ZTU|Zaqatala|AZ|AZ-ZAQ|Zaqatala International Airport|41.558|46.669|3|medium|0
UBBZ|ZZE|Zangilan|AZ|AZ-ZAN|Zangilan International Airport|39.114|46.744|3|small|0
UBEE|YLV|Yevlakh|AZ|AZ-YE|Yevlakh Airport|40.632|47.142|5|small|0
UBLC|LHL|Lachin|AZ|AZ-LAC|Lachin International Airport|39.884|46.363|4|medium|1
UBTT|ZXT|Zabrat|AZ|AZ-BA|Zabrat Airport|40.495|49.977|6|medium|0
UCFL|IKU|Tamchy|KG|KG-Y|Issyk-Kul International Airport|42.586|76.701|3|large|1
UCFM|BSZ|Bishkek|KG|KG-C|Manas International Airport|43.061|74.478|2|large|1
UCFO|OSS|Osh|KG|KG-O|Osh International Airport|40.609|72.793|2|large|1
UDSG|LWN|Gyumri|AM|AM-SH|Shirak International Airport|40.750|43.859|4|large|1
UDYZ|EVN|Yerevan|AM|AM-ER|Zvartnots International Airport|40.149|44.398|3|large|1
UEEE|YKS|Yakutsk|RU|RU-SA|Platon Oyunsky Yakutsk International Airport|62.093|129.771|0|large|1
UELL|NER|Neryungri|RU|RU-SA|Chulman Airport|56.914|124.914|1|medium|1
UERP|PYJ|Yakutia|RU|RU-SA|Polyarny Airport|66.400|112.030|1|medium|1
UERR|MJZ|Mirny|RU|RU-SA|Mirny Airport|62.535|114.039|0|medium|1
UESO|CKH|Chokurdah|RU|RU-SA|Chokurdakh Airport|70.623|147.902|1|medium|1
UEST|IKS|Tiksi|RU|RU-SA|Tiksi Airport|71.698|128.903|0|medium|1
UGAM||Ambrolauri|GE|GE-RL|Ambrolauri Airport|42.527|43.135|4|medium|1
UGKO|KUT|Kopitnari|GE|GE-IM|David the Builder Kutaisi International Airport|42.177|42.485|3|large|1
UGMS||Mestia|GE|GE-SZ|Mestia Queen Tamar Airport|43.054|42.749|4|small|1
UGSB|BUS|Batumi|GE|GE-AJ|Alexander Kartveli Batumi International Airport|41.609|41.600|4|large|1
UGTB|TBS|Tbilisi|GE|GE-TB|Tbilisi International Airport|41.669|44.955|2|large|1
UHBB|BQS|Blagoveschensk|RU|RU-AMU|Ignatyevo Airport|50.427|127.416|1|medium|1
UHBP||Ekimchan|RU|RU-AMU|Ekimchan Airport|53.076|132.951|9|small|0
UHHH|KHV|Khabarovsk|RU|RU-KHA|Khabarovsk Novy Airport|48.528|135.189|0|medium|1
UHHO||Troitskoye|RU|RU-KHA|Troitskoye Airport|49.445|136.571|9|small|0
UHMA|DYR|Anadyr|RU|RU-CHU|Ugolny Yuri Ryktheu Airport|64.735|177.741|0|medium|1
UHMD|PVS|Chukotka|RU|RU-CHU|Provideniya Bay Airport|64.378|-173.243|4|medium|0
UHMG||Chaybukha|RU|RU-MAG|Chaybukha Airport|61.835|160.548|1|medium|0
UHMM|GDX|Magadan|RU|RU-MAG|Sokol Airport|59.911|150.720|0|medium|1
UHMP|PWE|Apapelgino|RU|RU-CHU|Pevek Airport|69.783|170.597|1|medium|1
UHNN|NLI|Nikolayevsk-na-Amure Airport|RU|RU-KHA|Nikolayevsk-na-Amure Airport|53.155|140.650|1|medium|1
UHPP|PKC|Petropavlovsk-Kamchatsky|RU|RU-KAM|Yelizovo Airport|53.169|158.451|0|large|1
UHSH|OHH|Okha|RU|RU-SAK|Okha Airport|53.516|142.881|3|small|0
UHSS|UUS|Yuzhno-Sakhalinsk|RU|RU-SAK|Yuzhno-Sakhalinsk International Airport|46.885|142.717|1|large|1
UHWW|VVO|Artyom|RU|RU-PRI|Vladivostok International Airport|43.396|132.148|1|large|1
UIAA|HTA|Chita|RU|RU-ZAB|Chita-Kadala International Airport|52.026|113.305|2|large|1
UIBB|BTK|Bratsk|RU|RU-IRK|Bratsk Airport|56.370|101.702|0|medium|1
UIII|IKT|Irkutsk|RU|RU-IRK|Irkutsk International Airport|52.267|104.396|2|large|1
UIKB|ODO|Bodaybo|RU|RU-IRK|Bodaybo Airport|57.866|114.243|9|small|1
UIKK|KCK|Kirensk|RU|RU-IRK|Kirensk Airport|57.773|108.064|9|small|0
UINN||Nizhneudinsk|RU|RU-IRK|Nizhneudinsk Airport|54.890|99.066|9|small|0
UIUU|UUD|Ulan Ude|RU|RU-BU|Baikal International Airport|51.809|107.440|1|large|1
UKBB|KBP|Boryspil|UA|UA-32|Boryspil International Airport|50.345|30.895|1|large|0
UKCM|MPW|Mariupol|UA|UA-14|Mariupol International Airport|47.076|37.450|2|medium|0
UKDD|DNK|Dnipro|UA|UA-12|Dnipro International Airport|48.357|35.101|3|medium|0
UKDE|OZH|Zaporizhia|UA|UA-23|Zaporizhzhia International Airport|47.867|35.315|5|medium|0
UKDR|KWG|Kryvyi Rih|UA|UA-12|Kryvyi Rih International Airport|48.043|33.210|2|medium|0
UKFF|SIP|Simferopol|UA|UA-43|Simferopol International Airport|45.052|33.975|0|large|0
UKHH|HRK|Kharkiv|UA|UA-63|Kharkiv International Airport|49.927|36.291|2|medium|0
UKKE|CKC|Cherkasy|UA|UA-71|Cherkasy International Airport|49.416|31.995|3|medium|0
UKKK|IEV|Kyiv|UA|UA-30|Igor Sikorsky Kyiv International Airport (Zhuliany)|50.402|30.452|6|medium|0
UKKM||Kiev|UA|UA-32|Hostomel Airport|50.603|30.192|5|medium|0
UKLI|IFO|Ivano-Frankivsk|UA|UA-26|Ivano-Frankivsk International Airport|48.884|24.686|3|medium|0
UKLL|LWO|Lviv|UA|UA-46|Lviv International Airport|49.813|23.956|2|large|0
UKLN|CWC|Chernivtsi|UA|UA-77|Chernivtsi International Airport|48.259|25.981|4|medium|0
UKLR|RWN|Rivne|UA|UA-19|Rivne International Airport|50.607|26.142|1|medium|0
UKLU|UDJ|Uzhhorod|UA|UA-21|Uzhhorod International Airport|48.634|22.263|5|medium|0
UKOH|KHE|Kherson|UA|UA-65|Kherson International Airport|46.676|32.506|4|medium|0
UKON|NLV|Mykolaiv|UA|UA-48|Mykolaiv International Airport [CLOSED]|47.058|31.920|3|medium|0
UKOO|ODS|Odesa|UA|UA-51|Odesa International Airport|46.427|30.673|2|large|0
UKWW|VIN|Vinnitsa|UA|UA-05|Vinnytsia/Gavyryshivka International Airport|49.243|28.614|3|medium|0
ULAA|ARH|Archangelsk|RU|RU-ARK|Talagi Airport|64.600|40.717|0|medium|1
ULDD|AMV|Amderma|RU|RU-NEN|Amderma Airport|69.764|61.557|1|medium|1
ULKK|KSZ|Kotlas|RU|RU-ARK|Kotlas Airport|61.236|46.697|2|medium|1
ULLI|LED|St. Petersburg|RU|RU-SPE|Pulkovo Airport|59.800|30.263|1|large|1
ULMM|MMK|Murmansk|RU|RU-MUR|Emperor Nicholas II Murmansk Airport|68.782|32.751|0|large|1
ULOL|VLU|Velikiye Luki|RU|RU-PSK|Velikiye Luki Airport|56.381|30.608|9|medium|0
ULOO|PKV|Pskov|RU|RU-PSK|Princess Olga Pskov International Airport|57.781|28.394|2|medium|1
ULPB|PES|Petrozavodsk|RU|RU-KR|Petrozavodsk Airport|61.885|34.155|2|medium|1
ULWC|CEE|Cherepovets|RU|RU-VLG|Cherepovets Airport|59.274|38.016|1|medium|1
ULWW|VGD|Vologda|RU|RU-VLG|Vologda Airport|59.283|39.944|2|medium|0
UMBB|BQT|Brest|BY|BY-BR|Brest International Airport|52.108|23.897|3|large|1
UMGG|GME|Gomel|BY|BY-HO|Gomel Airport|52.527|31.017|3|medium|1
UMII|VTB|Vitebsk|BY|BY-VI|Vitebsk Vostochny Airport|55.126|30.350|3|medium|0
UMIO|TXC|Orsha|BY|BY-VI|Orsha Airport - Balbasovo Air Base|54.440|30.297|4|medium|0
UMKK|KGD|Kaliningrad|RU|RU-KGD|Khrabrovo Airport|54.892|20.599|3|large|1
UMMG|GNA|Hrodna|BY|BY-HR|Hrodna Airport|53.602|24.054|3|medium|0
UMMS|MSQ|Minsk|BY|BY-MI|Minsk National Airport|53.888|28.040|1|large|1
UMOO|MVQ|Mogilev|BY|BY-MA|Mogilev Airport|53.955|30.095|3|medium|1
UNAA|ABA|Abakan|RU|RU-KK|Abakan International Airport|53.740|91.385|0|large|1
UNBB|BAX|Barnaul|RU|RU-ALT|Barnaul Gherman Titov International Airport|53.361|83.540|2|large|1
UNBG|RGK|Gorno-Altaysk|RU|RU-AL|Gorno-Altaysk Airport|51.969|85.837|6|medium|0
UNEE|KEJ|Kemerovo|RU|RU-KEM|Alexei Leonov Kemerovo International Airport|55.270|86.107|2|large|1
UNII|EIE|Yeniseysk|RU|RU-KYA|Yeniseysk Airport|58.474|92.113|9|medium|1
UNKL|KJA|Krasnoyarsk|RU|RU-KYA|Krasnoyarsk International Airport|56.176|92.486|2|large|1
UNNT|OVB|Novosibirsk|RU|RU-NVS|Novosibirsk Tolmachevo Airport|55.020|82.619|3|large|1
UNOO|OMS|Omsk|RU|RU-OMS|Omsk Central Airport|54.963|73.312|0|large|1
UNTT|TOF|Tomsk|RU|RU-TOM|Tomsk Kamov Airport|56.380|85.208|3|large|1
UNWW|NOZ|Novokuznetsk|RU|RU-KEM|Spichenkovo Airport|53.811|86.877|3|medium|1
UOHH|HTG|Khatanga|RU|RU-KYA|Khatanga Airport|71.978|102.491|1|medium|1
UOII|IAA|Igarka|RU|RU-KYA|Igarka Airport|67.437|86.622|2|medium|1
UOOO|NSK|Norilsk|RU|RU-KYA|Alykel International Airport|69.308|87.326|0|large|1
URKA|AAQ|Krasnyi Kurgan|RU|RU-KDA|Anapa Vityazevo Airport|45.002|37.347|3|medium|0
URKK|KRR|Krasnodar|RU|RU-KDA|Krasnodar Pashkovsky International Airport|45.034|39.174|2|large|1
URMG|GRV|Grozny|RU|RU-CE|Akhmat Kadyrov Grozny International Airport|43.388|45.700|4|large|1
URML|MCX|Makhachkala|RU|RU-DA|Makhachkala Uytash International Airport|42.817|47.652|2|large|1
URMM|MRV|Mineralnyye Vody|RU|RU-STA|Mineralnye Vody Airport|44.225|43.082|1|large|1
URMN|NAL|Nalchik|RU|RU-KB|Nalchik Airport|43.513|43.637|4|medium|1
URMO|OGZ|Beslan|RU|RU-SE|Vladikavkaz Beslan International Airport|43.205|44.607|3|medium|1
URMT|STW|Stavropol|RU|RU-STA|Stavropol Shpakovskoye Airport|45.109|42.113|3|medium|1
URRP|ROV|Rostov-on-Don|RU|RU-ROS|Platov International Airport|47.494|39.925|3|large|0
URSS|AER|Sochi|RU|RU-KDA|Sochi International Airport|43.450|39.957|3|large|1
URWA|ASF|Astrakhan|RU|RU-AST|Astrakhan Narimanovo Boris M. Kustodiev International Airport|46.283|48.011|2|large|1
URWI|ESL|Elista|RU|RU-KL|Elista Airport|46.374|44.331|2|medium|1
URWW|VOG|Volgograd|RU|RU-VGG|Volgograd International Airport|48.781|44.339|0|large|1
USCC|CEK|Chelyabinsk|RU|RU-CHE|Kurchatov Chelyabinsk International Airport|55.303|61.505|3|large|1
USCM|MQF|Magnitogorsk|RU|RU-BA|Magnitogorsk International Airport|53.392|58.755|2|large|1
USDA|SBT|Sabetta|RU|RU-YAN|Sabetta International Airport|71.219|72.052|0|medium|1
USDD|SLY|Salekhard|RU|RU-YAN|Salekhard Airport|66.591|66.611|0|medium|1
USHH|HMA|Khanty-Mansiysk|RU|RU-KHM|Khanty Mansiysk Airport|61.029|69.086|2|medium|1
USMM|NYM|Nadym|RU|RU-YAN|Nadym Airport|65.481|72.699|2|medium|1
USMU|NUX|Novy Urengoy|RU|RU-YAN|Novy Urengoy Airport|66.069|76.520|1|medium|1
USNN|NJC|Nizhnevartovsk|RU|RU-KHM|Nizhnevartovsk Airport|60.949|76.484|3|large|1
USPP|PEE|Perm|RU|RU-PER|Perm International Airport|57.915|56.021|1|large|1
USRK|KGP|Kogalym|RU|RU-KHM|Kogalym International Airport|62.190|74.534|3|medium|1
USRR|SGC|Surgut|RU|RU-KHM|Surgut International Airport|61.341|73.406|0|large|1
USSS|SVX|Yekaterinburg|RU|RU-SVE|Koltsovo Airport|56.743|60.803|2|large|1
USTR|TJM|Tyumen|RU|RU-TYU|Roshchino International Airport|57.179|65.328|1|large|1
UTAA|ASB|Ashgabat|TM|TM-S|Ashgabat International Airport|37.987|58.361|1|large|1
UTAE|KEA|Kerki|TM|TM-L|Kerki Airport|37.822|65.135|6|small|0
UTAK|KRW|Turkmenbaşy|TM|TM-B|Turkmenbaşy International Airport|40.063|53.005|2|medium|1
UTAM|MYP|Mary|TM|TM-M|Mary International Airport|37.624|61.896|2|medium|1
UTAN|BKN|Balkanabat|TM|TM-B|Balkanabat International Airport|39.681|54.206|6|medium|1
UTAT|TAZ|Daşoguz|TM|TM-D|Dashoguz International Airport|41.760|59.836|4|large|1
UTAV|CRZ|Türkmenabat|TM|TM-L|Türkmenabat International Airport|38.931|63.564|3|large|1
UTDD|DYU|Dushanbe|TJ|TJ-DU|Dushanbe International Airport|38.544|68.823|2|large|1
UTDK|TJU|Kulob|TJ|TJ-KT|Kulob International Airport|37.988|69.805|3|large|1
UTDL|LBD|Khujand|TJ|TJ-SU|Khujand International Airport|40.215|69.695|3|large|1
UTDT|KQT|Bokhtar|TJ|TJ-KT|Bokhtar International Airport|37.866|68.864|4|large|1
UUBC|KLF|Kaluga|RU|RU-KLU|Grabtsevo Airport|54.550|36.367|3|medium|0
UUBI|IWA|Ivanovo|RU|RU-IVA|Ivanovo South Airport|56.939|40.941|2|medium|1
UUBP|BZK|Bryansk|RU|RU-BRY|Bryansk International Airport|53.214|34.176|1|medium|0
UUBW|ZIA|Moscow|RU|RU-MOS|Zhukovsky International Airport|55.553|38.150|6|large|1
UUDD|DME|Moscow|RU|RU-MOS|Domodedovo International Airport|55.409|37.906|5|large|1
UUDL|IAR|Tunoshna|RU|RU-YAR|Golden Ring Yaroslavl International Airport|57.561|40.157|3|large|1
UUEE|SVO|Moscow|RU|RU-MOS|Sheremetyevo International Airport|55.977|37.387|0|large|1
UUEM|KLD|Tver|RU|RU-TVE|Migalovo Air Base|56.825|35.758|3|medium|0
UUOB|EGO|Belgorod|RU|RU-BEL|Belgorod International Airport|50.644|36.590|4|medium|0
UUOK|URS|Kursk|RU|RU-KRS|Kursk East Airport|51.751|36.296|3|medium|0
UUOL|LPK|Lipetsk|RU|RU-LIP|Lipetsk Airport|52.703|39.538|3|medium|0
UUOO|VOZ|Voronezh|RU|RU-VOR|Voronezh International Airport|51.814|39.231|2|medium|1
UUWW|VKO|Moscow|RU|RU-MOW|Vnukovo International Airport|55.591|37.262|5|large|1
UUYH|UCT|Ukhta|RU|RU-KO|Ukhta Airport|63.567|53.805|2|medium|1
UUYS|USK|Usinsk|RU|RU-KO|Usinsk Airport|66.005|57.367|1|medium|1
UUYT||Ust-Kulom|RU|RU-KO|Ust-Kulom Airport|61.690|53.710|9|small|0
UUYW|VKT|Vorkuta|RU|RU-KO|Vorkuta Airport|67.489|63.993|2|medium|1
UUYY|SCW|Syktyvkar|RU|RU-KO|Syktyvkar Airport|61.647|50.845|0|medium|1
UWGG|GOJ|Nizhny Novgorod|RU|RU-NIZ|Nizhny Novgorod / Strigino International Airport|56.227|43.785|1|large|1
UWKD|KZN|Kazan|RU|RU-TA|Kazan International Airport|55.606|49.279|1|large|1
UWKE|NBC|Nizhnekamsk|RU|RU-TA|Begishevo Airport|55.565|52.092|2|medium|1
UWKS|CSY|Cheboksary|RU|RU-CU|Cheboksary Airport|56.090|47.347|3|medium|1
UWLL|ULV|Ulyanovsk|RU|RU-ULY|Ulyanovsk Baratayevka Airport|54.270|48.226|5|medium|1
UWLW|ULY|Cherdakly|RU|RU-ULY|Ulyanovsk Vostochny Airport|54.401|48.803|4|medium|1
UWOO|REN|Orenburg|RU|RU-ORE|Orenburg Central Airport|51.793|55.457|0|medium|1
UWOR|OSW|Orsk|RU|RU-ORE|Orsk Airport|51.072|58.596|2|medium|1
UWPP|PEZ|Penza|RU|RU-PNZ|Penza Airport|53.111|45.021|3|medium|1
UWPS|SKX|Saransk|RU|RU-MO|Saransk International Airport|54.125|45.212|3|large|1
UWSG|GSV|Saratov|RU|RU-SAR|Gagarin International Airport|51.713|46.171|2|large|1
UWUU|UFA|Ufa|RU|RU-BA|Ufa International Airport|54.557|55.874|3|large|1
UWWW|KUF|Samara|RU|RU-SAM|Kurumoch International Airport|53.505|50.164|3|large|1
UZFA|AZN|Andijan|UZ|UZ-AN|Andijan International Airport|40.728|72.294|5|medium|1
UZFF|FEG|Fergana|UZ|UZ-FA|Fergana International Airport|40.359|71.745|4|medium|1
UZFN|NMA|Namangan|UZ|UZ-NG|Namangan International Airport|40.985|71.558|3|medium|1
UZNN|NCU|Nukus|UZ|UZ-QR|Nukus International Airport|42.488|59.623|1|large|1
UZNU|UGC|Urgench|UZ|UZ-XO|Urgench International Airport|41.583|60.643|3|large|1
UZSA|NVI|Navoi|UZ|UZ-NW|Navoi International Airport|40.118|65.173|4|medium|1
UZSB|BHK|Bukhara|UZ|UZ-BU|Bukhara International Airport|39.775|64.482|1|large|1
UZSK|KSQ|Karshi|UZ|UZ-QA|Karshi Airport|38.802|65.773|3|medium|1
UZSS|SKD|Samarkand|UZ|UZ-SA|Samarkand International Airport|39.702|66.981|3|large|1
UZST|TMJ|Termez|UZ|UZ-SU|Termez Airport|37.287|67.312|1|medium|1
UZTP|TVT|Tashkent|UZ|UZ-TO|Tashkent-Humo International Airport|41.313|69.396|6|medium|0
UZTT|TAS|Tashkent|UZ|UZ-TO|Tashkent International Airport|41.258|69.281|1|large|1
VAAH|AMD|Ahmedabad|IN|IN-GJ|Sardar Vallabh Patel International Airport|23.077|72.635|1|large|1
VAAK|AKD|Akola|IN|IN-MM|Akola Airport|20.699|77.057|9|medium|0
VAAM|AVR|Amravati|IN|IN-MM|Amravati  Airport|20.815|77.718|6|medium|1
VAAU|IXU|Aurangabad|IN|IN-MM|Aurangabad Airport|19.863|75.396|3|medium|1
VABB|BOM|Mumbai|IN|IN-MM|Chhatrapati Shivaji Maharaj International Airport|19.089|72.868|0|large|1
VABJ|BHJ|Bhuj|IN|IN-GJ|Bhuj Airport|23.288|69.670|4|medium|1
VABO|BDQ|Vadodara|IN|IN-GJ|Vadodara International Airport|22.336|73.226|4|large|1
VABP|BHO|Bhopal|IN|IN-MP|Raja Bhoj International Airport|23.288|77.337|3|large|1
VABV|BHU|Bhavnagar|IN|IN-GJ|Bhavnagar Airport|21.752|72.185|3|medium|1
VADN|NMB|Daman|IN|IN-DH|Daman Airport|20.434|72.843|6|medium|0
VADU|DIU|Diu|IN|IN-DH|Diu Airport|20.714|70.922|4|small|1
VAGD|GDB|Gondia|IN|IN-MM|Gondia Airport|21.527|80.290|3|medium|1
VAHS|HSR|Rajkot|IN|IN-GJ|Rajkot International Airport|22.379|71.039|3|large|1
VAID|IDR|Indore|IN|IN-MP|Devi Ahilya Bai Holkar International Airport|22.721|75.801|2|large|1
VAJB|JLR|Jabalpur|IN|IN-MP|Jabalpur Airport|23.178|80.052|2|medium|1
VAJJ||Mumbai|IN|IN-MM|Juhu Aerodrome|19.098|72.834|6|small|0
VAJL|JLG|Jalgaon|IN|IN-MM|Jalgaon Airport|20.963|75.627|3|small|1
VAJM|JGA|Jamnagar|IN|IN-GJ|Jamnagar Airport|22.465|70.013|4|medium|1
VAKD||Khandwa|IN|IN-MP|Khandwa Airport|21.857|76.337|9|small|0
VAKE|IXY|Kandla|IN|IN-GJ|Kandla Airport|23.113|70.100|4|medium|1
VAKP|KLH|Kolhapur|IN|IN-MM|Kolhapur Airport|16.665|74.289|4|medium|1
VAKS|IXK|Keshod|IN|IN-GJ|Keshod Airport|21.317|70.270|4|medium|1
VANM|NMI|Navi Mumbai|IN|IN-MM|Navi Mumbai International Airport|18.985|73.065|6|large|1
VANP|NAG|Nagpur|IN|IN-MM|Dr. Babasaheb Ambedkar International Airport|21.092|79.047|1|large|1
VAOZ|ISK|Nashik|IN|IN-MM|Nashik International Airport|20.119|73.913|3|large|1
VAPO|PNQ|Pune|IN|IN-MM|Pune International Airport|18.582|73.920|3|large|1
VAPR|PBD|Porbandar|IN|IN-GJ|Porbandar Airport|21.650|69.656|2|medium|1
VASD|SAG|Kakadi|IN|IN-MM|Shirdi International Airport|19.689|74.374|4|large|1
VASL|SSE|Solapur|IN|IN-MM|Solapur Airport|17.628|75.935|9|medium|0
VASU|STV|Surat|IN|IN-GJ|Surat International Airport|21.116|72.743|4|large|1
VAUD|UDR|Udaipur|IN|IN-RJ|Maharana Pratap Airport|24.618|73.896|3|medium|1
VCBI|CMB|Colombo|LK|LK-1|Bandaranaike International Colombo Airport|7.181|79.884|5|large|1
VCCA|ACJ|Anuradhapura|LK|LK-7|Anuradhapura Airport|8.302|80.428|9|medium|0
VCCB|BTC|Batticaloa|LK|LK-5|Batticaloa International Airport|7.705|81.677|9|medium|1
VCCC|RML|Colombo|LK|LK-1|Colombo Ratmalana International Airport|6.822|79.886|1|large|1
VCCJ|JAF|Jaffna|LK|LK-4|Jaffna International Airport|9.792|80.070|3|large|1
VCCT|TRR|Trincomalee|LK|LK-5|China Bay Airport|8.539|81.181|9|medium|1
VCRI|HRI|Mattala|LK|LK-3|Mattala Rajapaksa International Airport|6.284|81.124|3|medium|1
VDDS|DSY|Ta Noun|KH|KH-9|Dara Sakor International Airport|10.914|103.227|6|large|1
VDKC||Kompong Cham|KH|KH-3|Kampong Cham Airport|12.029|105.441|9|small|0
VDPP|PNH|Phnom Penh (Pou Senchey)|KH|KH-12|Phnom Penh International Airport|11.547|104.845|2|large|0
VDSA|SAI|Siem Reap|KH|KH-17|Siem Reap-Angkor International Airport|13.370|104.224|2|large|1
VDSV|KOS|Preah Sihanouk|KH|KH-18|Sihanouk International Airport|10.571|103.632|3|large|1
VDTI|KTI|Phnom Penh (Boeng Khyang)|KH|KH-8|Techo International Airport|11.360|104.921|6|large|1
VEAB|IXD|Allahabad|IN|IN-UP|Prayagraj Airport|25.440|81.734|4|medium|1
VEAH|AZH|Azamgarh|IN|IN-UP|Azamgarh Airport|26.153|83.118|6|small|0
VEAN|IXV||IN|IN-AR|Along Airport|28.175|94.802|4|medium|0
VEAT|IXA|Agartala|IN|IN-TR|Agartala - Maharaja Bir Bikram Airport|23.887|91.240|4|medium|1
VEAY|AYJ|Faizabad|IN|IN-UP|Maharshi Valmiki International Airport|26.748|82.164|3|medium|1
VEBD|IXB|Siliguri|IN|IN-WB|Bagdogra Airport|26.681|88.329|4|large|1
VEBI|SHL|Shillong|IN|IN-ML|Shillong Airport|25.704|91.979|4|medium|1
VEBN|VNS|Varanasi|IN|IN-UP|Lal Bahadur Shastri International Airport|25.452|82.863|3|large|1
VEBS|BBI|Bhubaneswar|IN|IN-OR|Biju Patnaik International Airport|20.251|85.815|2|large|1
VEBU|PAB|Bilaspur|IN|IN-CT|Bilaspur Airport|21.988|82.111|3|medium|1
VECC|CCU|Kolkata|IN|IN-WB|Netaji Subhash Chandra Bose International Airport|22.654|88.448|0|large|1
VECO|COH|Cooch Behar|IN|IN-WB|Cooch Behar Airport|26.331|89.467|3|small|0
VECT|CWK|Chitrakoot|IN|IN-UP|Chitrakoot Airport|25.168|80.936|6|small|0
VECX|KNU|Kanpur|IN|IN-UP|Kanpur Airport|26.404|80.410|2|medium|1
VEDG|RDP|Durgapur|IN|IN-WB|Kazi Nazrul Islam Airport|23.622|87.243|3|medium|1
VEDO|DGH|Deoghar|IN|IN-JH|Deoghar Airport|24.447|86.705|4|small|1
VEDZ|DEP|Daporijo|IN|IN-AR|Daporijo Airport|27.986|94.223|4|small|0
VEGK|GOP|Gorakhpur|IN|IN-UP|Gorakhpur Airport|26.740|83.450|4|medium|1
VEGT|GAU|Guwahati|IN|IN-AS|Lokpriya Gopinath Bordoloi International Airport|26.107|91.585|2|large|1
VEGY|GAY|Gaya|IN|IN-BR|Gaya Airport|24.744|84.951|4|medium|1
VEHX||Jalpaiguri|IN|IN-WB|Hashimara Air Force Station|26.698|89.369|4|medium|0
VEIM|IMF|Imphal|IN|IN-MN|Bir Tikendrajit International Airport|24.760|93.897|2|large|1
VEJH|JRG||IN|IN-OR|Jharsuguda Airport|21.913|84.050|3|small|1
VEJR|JGB|Jagdalpur|IN|IN-CT|Jagdalpur Airport|19.074|82.037|3|small|1
VEJS|IXW|Jamshedpur|IN|IN-JH|Sonari Airport|22.814|86.169|3|medium|0
VEJT|JRH|Jorhat|IN|IN-AS|Jorhat Airport|26.730|94.175|4|medium|1
VEKI|KBK|Kushinagar|IN|IN-UP|Kushinagar International Airport|26.777|83.889|3|medium|0
VEKO|HJR|Khajuraho|IN|IN-MP|Khajuraho Airport|24.817|79.919|3|medium|1
VEKU|IXS|Silchar|IN|IN-AS|Silchar Airport|24.913|92.979|4|medium|1
VELP|AJL|Aizawl (Lengpui)|IN|IN-MZ|Lengpui Airport|23.841|92.620|3|medium|1
VELR|IXI|Lilabari|IN|IN-AS|Lilabari North Lakhimpur Airport|27.296|94.097|3|medium|1
VEMN|DIB|Dibrugarh|IN|IN-AS|Dibrugarh Airport|27.484|95.017|1|medium|1
VEMR|DMU|Dimapur|IN|IN-NL|Dimapur Airport|25.884|93.771|3|medium|1
VEPT|PAT|Patna|IN|IN-BR|Jay Prakash Narayan Airport|25.591|85.088|1|medium|1
VEPY|PYG|Pakyong|IN|IN-SK|Pakyong Airport|27.231|88.587|3|small|0
VERB||Tarauna|IN|IN-UP|Fursatganj Airport|26.249|81.381|4|small|0
VERC|IXR|Ranchi|IN|IN-JH|Birsa Munda Airport|23.314|85.322|2|medium|1
VERK|RRK|Rourkela|IN|IN-OR|Rourkela Airport|22.257|84.815|3|medium|0
VERP|RPR|Raipur|IN|IN-CT|Swami Vivekananda Airport|21.180|81.739|3|medium|1
VERU|RUP|Rupsi|IN|IN-AS|Rupsi Airport|26.142|89.908|4|small|0
VERW|REW|Rewa|IN|IN-MP|Rewa Airport, Chorhata, REWA|24.503|81.220|6|medium|1
VETJ|TEI|Tezu|IN|IN-AR|Tezu Airport|27.941|96.134|3|small|0
VETZ|TEZ||IN|IN-AS|Tezpur Airport|26.709|92.785|3|medium|1
VEZO|ZER|Ziro|IN|IN-AR|Ziro Airport|27.588|93.828|5|medium|0
VGCB|CXB|Cox's Bazar|BD|BD-B|Cox's Bazar Airport|21.458|91.963|9|medium|1
VGEG|CGP|Chattogram (Chittagong)|BD|BD-B|Shah Amanat International Airport|22.250|91.813|3|large|1
VGHS|DAC|Dhaka|BD|BD-C|Hazrat Shahjalal International Airport|23.843|90.398|2|large|1
VGIS|IRD|Ishurdi|BD|BD-E|Ishurdi Airport|24.152|89.049|9|medium|0
VGJR|JSR|Jashore (Jessore)|BD|BD-D|Jessore Airport|23.184|89.161|9|medium|1
VGRJ|RJH|Rajshahi|BD|BD-E|Shah Makhdum Airport|24.437|88.617|9|medium|1
VGSY|ZYL|Sylhet|BD|BD-G|Osmany International Airport|24.964|91.865|9|large|1
VGTJ||Dhaka|BD|BD-C|Tejgaon Airport|23.779|90.383|9|small|0
VHHH|HKG|Hong Kong|HK|HK-NT|Hong Kong International Airport|22.312|113.915|0|large|1
VIAG|AGR|Agra|IN|IN-UP|Agra Airport / Agra Air Force Station|27.158|77.961|4|medium|1
VIAR|ATQ|Amritsar|IN|IN-PB|Sri Guru Ram Das Ji International Airport|31.710|74.797|6|large|1
VIBR|KUU|Bhuntar|IN|IN-HP|Kullu Manali Airport|31.877|77.154|4|medium|1
VIBY|BEK|Bareilly|IN|IN-UP|Bareilly Air Force Station|28.422|79.451|4|medium|1
VICG|IXC|Chandigarh|IN|IN-CH|Shaheed Bhagat Singh International Airport|30.674|76.788|4|large|1
VIDD||New Delhi|IN|IN-DL|Safdarjung Airport|28.585|77.204|6|medium|0
VIDN|DED|Dehradun (Jauligrant)|IN|IN-UT|Dehradun Jolly Grant Airport|30.189|78.177|3|medium|1
VIDP|DEL|New Delhi|IN|IN-DL|Indira Gandhi International Airport|28.556|77.095|0|large|1
VIGG|DHM|Kangra|IN|IN-HP|Kangra Airport|32.165|76.263|3|medium|1
VIGR|GWL|Gwalior|IN|IN-MP|Gwalior Airport|26.293|78.228|3|medium|1
VIHR|HSS|Hisar|IN|IN-HR|Maharaja Agrasen International Airport|29.186|75.741|9|large|1
VIJN|||IN|IN-UP|Jhansi Airport|25.491|78.558|9|small|0
VIJO|JDH|Jodhpur|IN|IN-RJ|Jodhpur Airport|26.251|73.049|2|medium|1
VIJP|JAI|Jaipur|IN|IN-RJ|Jaipur International Airport|26.824|75.812|3|large|1
VIJR|JSA||IN|IN-RJ|Jaisalmer Airport|26.889|70.865|3|medium|1
VIJU|IXJ|Jammu|IN|IN-JK|Jammu Airport|32.689|74.838|5|medium|1
VIKG|KQH|Ajmer (Kishangarh)|IN|IN-RJ|Kishangarh Airport Ajmer|26.591|74.813|3|medium|1
VIKO|KTU|Kota|IN|IN-RJ|Kota Airport|25.160|75.846|3|medium|0
VILD|LUH||IN|IN-PB|Ludhiana Airport|30.855|75.953|4|medium|0
VILH|IXL|Leh|IN|IN-LA|Leh Kushok Bakula Rimpochee Airport|34.136|77.547|2|medium|1
VILK|LKO|Lucknow|IN|IN-UP|Chaudhary Charan Singh International Airport|26.761|80.889|1|large|1
VIPT|PGH|Pantnagar|IN|IN-UP|Pantnagar Airport|29.033|79.474|3|medium|1
VISM|SLV|Jubbarhatti|IN|IN-HP|Shimla Airport|31.082|77.068|5|small|0
VISP|SWN|Sherpur Naqeebpur|IN|IN-UP|Sarsawa Air Force Station|29.994|77.425|4|small|0
VISR|SXR|Srinagar|IN|IN-JK|Srinagar International Airport|33.987|74.774|3|large|1
VIUT|||IN|IN-RJ|Uttarlai Airport|25.813|71.482|3|small|0
VLAP|AOU|Attopeu|LA|LA-AT|Attopeu Airport|14.793|107.045|9|small|0
VLLB|LPQ|Luang Phabang|LA|LA-LP|Luang Phabang International Airport|19.904|102.167|3|large|1
VLLN|LXG|Luang Namtha|LA|LA-LM|Luang Namtha Airport|20.967|101.400|2|small|1
VLPS|PKZ|Pakse|LA|LA-CH|Pakse International Airport|15.134|105.780|4|large|1
VLSB|ZBY|Sainyabuli|LA|LA-XA|Sayaboury Airport|19.244|101.709|9|small|0
VLSK|ZVK||LA|LA-SV|Savannakhet Airport|16.557|104.760|4|medium|0
VLSV|VNA|Salavan|LA|LA-SL|Salavan Airport|15.709|106.411|9|small|0
VLTK|THK|Thakhek|LA|LA-KH|Thakhek Airport|17.378|104.857|9|small|0
VLVT|VTE|Vientiane|LA|LA-VT|Wattay International Airport|17.985|102.567|5|large|1
VMMC|MFM|Nossa Senhora do Carmo|MO|MO-CAR|Macau International Airport|22.150|113.592|4|large|1
VNBW|BWA|Siddharthanagar (Bhairahawa)|NP|NP-P5|Gautam Buddha International Airport|27.505|83.410|9|large|1
VNJL|JUM|Jumla|NP|NP-P6|Jumla Airport|29.274|82.193|9|small|1
VNKT|KTM|Kathmandu|NP|NP-P3|Tribhuvan International Airport|27.697|85.359|1|large|1
VNPK|PKR|Pokhara|NP|NP-P4|Pokhara Domestic Airport|28.201|83.981|9|medium|1
VNSI|SIF|Simara|NP|NP-P2|Simara Airport|27.160|84.980|9|small|1
VNSK|SKH|Surkhet|NP|NP-P6|Surkhet Airport|28.586|81.636|9|small|1
VNTJ|TPJ|Taplejung|NP|NP-P1|Taplejung Airport|27.351|87.695|9|medium|1
VNVT|BIR|Biratnagar|NP|NP-P1|Biratnagar Airport|26.482|87.264|9|medium|1
VOAR||Arakkonam|IN|IN-TN|INS Rajali / Arakkonam Naval Air Station|13.071|79.691|6|small|0
VOAT|AGX|Agatti|IN|IN-LD|Agatti Airport|10.824|72.176|3|medium|1
VOBG||Bangalore|IN|IN-KA|HAL Airport|12.950|77.668|5|medium|0
VOBI|BEP|Bellary|IN|IN-KA|Bellary Airport|15.163|76.883|9|medium|0
VOBL|BLR|Bengaluru|IN|IN-KA|Kempegowda International Airport Bengaluru|13.198|77.706|2|large|1
VOBM|IXG|Belgaum|IN|IN-KA|Belagavi Airport|15.859|74.618|2|medium|1
VOBX||Campbell Bay|IN|IN-AN|Campbell Bay Airport / INS Baaz|7.013|93.923|2|medium|0
VOBZ|VGA|Vijayawada|IN|IN-AP|Vijayawada International Airport|16.530|80.805|3|large|1
VOCB|CJB|Coimbatore|IN|IN-TN|Coimbatore International Airport|11.030|77.043|4|large|1
VOCC||Kochi|IN|IN-KL|INS Garuda / Willingdon Island Naval Air Station|9.946|76.272|9|small|0
VOCI|COK|Kochi|IN|IN-KL|Cochin International Airport|10.151|76.401|0|large|1
VOCL|CCJ|Calicut|IN|IN-KL|Calicut International Airport|11.136|75.955|3|large|1
VOCP|CDP|Kadapa|IN|IN-AP|Kadapa Airport|14.513|78.769|3|medium|1
VODX||Diglipur|IN|IN-AN|INS Kohassa|13.236|93.050|3|small|0
VOGA|GOX|Mopa|IN|IN-GA|Manohar International Airport|15.744|73.861|3|large|1
VOGB|GBI|Kalaburagi|IN|IN-KA|Kalaburagi Airport|17.308|76.965|3|small|1
VOGO|GOI|Vasco da Gama|IN|IN-GA|Goa Dabolim International Airport|15.380|73.833|4|large|1
VOHB|HBX|Hubballi|IN|IN-KA|Hubballi Airport|15.361|75.082|4|medium|1
VOHS|HYD|Hyderabad|IN|IN-TG|Rajiv Gandhi International Airport|17.231|78.430|1|large|1
VOHY|BPM|Hyderabad|IN|IN-TG|Begumpet Airport|17.453|78.468|6|medium|0
VOJV|VDY|Toranagallu|IN|IN-KA|Jindal Vijaynagar Airport|15.176|76.633|3|small|0
VOKN|CNN|Kannur|IN|IN-KL|Kannur International Airport|11.916|75.545|4|large|1
VOKU|KJB|Orvakal|IN|IN-AP|Kurnool Airport|15.716|78.169|3|medium|1
VOMD|IXM|Madurai|IN|IN-TN|Madurai Airport|9.835|78.093|3|medium|1
VOML|IXE|Mangaluru|IN|IN-KA|Mangaluru International Airport|12.955|74.887|2|large|1
VOMM|MAA|Chennai|IN|IN-TN|Chennai International Airport|12.990|80.169|1|large|1
VOMY|MYQ|Mysore|IN|IN-KA|Mysore Airport|12.230|76.654|3|medium|1
VOPB|IXZ|Port Blair|IN|IN-AN|Veer Savarkar International Airport / INS Utkrosh|11.640|92.729|1|large|1
VOPC|PNY|Puducherry (Pondicherry)|IN|IN-PY|Pondicherry Airport|11.968|79.812|4|medium|1
VORM||Ramnad|IN|IN-TN|Ramnad Naval Air Station|9.325|78.971|4|small|0
VORY|RJA|Madhurapudi|IN|IN-AP|Rajahmundry Airport|17.106|81.813|3|medium|1
VOSH|RQY|Shimoga|IN|IN-KA|Rashtrakavi Kuvempu Airport|13.858|75.619|4|medium|0
VOSM|SXV|Salem|IN|IN-TN|Salem Airport|11.783|78.066|3|medium|0
VOSR|SDW|Chipi|IN|IN-MM|Sindhudurg Airport|16.003|73.530|4|medium|1
VOTK|TCR|Vagaikulam|IN|IN-TN|Tuticorin Airport|8.724|78.026|4|small|1
VOTP|TIR|Tirupati|IN|IN-AP|Tirupati International Airport|13.632|79.540|4|large|1
VOTR|TRZ|Tiruchirappalli|IN|IN-TN|Tiruchirappalli International Airport|10.763|78.718|2|large|1
VOTV|TRV|Thiruvananthapuram|IN|IN-KL|Thiruvananthapuram International Airport|8.482|76.920|3|large|1
VOVI|VTZ|Visakhapatnam|IN|IN-AP|Alluri Sitarama Raju International Airport (Vizag)|17.972|83.504|6|large|1
VOVR||Vellore|IN|IN-TN|Vellore Airport|12.909|79.067|9|small|0
VOVZ|VTZ|Visakhapatnam|IN|IN-AP|INS Dega Airport (visakhapatnam international airport)|17.724|83.228|2|medium|0
VQPR|PBH|Paro|BT|BT-11|Paro International Airport|27.403|89.425|2|large|1
VRMG|GAN|Gan|MV|MV-01|Gan International Airport|-0.693|73.153|2|large|1
VRMH|HAQ|Haa Dhaalu Atoll|MV|MV-23|Hanimaadhoo International Airport|6.743|73.167|2|large|1
VRMM|MLE|Malé|MV|MV-MLE|Velana International Airport|4.192|73.529|1|large|1
VTBC||Khao Wua|TH|TH-22|Chanthaburi Airstrip|12.632|102.026|9|small|0
VTBD|DMK|Bangkok|TH|TH-10|Don Mueang International Airport|13.913|100.607|0|large|1
VTBI||Prachin Buri|TH|TH-25|Khao E To Airport|14.078|101.380|9|small|0
VTBO|TDX|Laem Ngop|TH|TH-23|Trat Airport|12.275|102.319|3|medium|1
VTBP||Mueang Prachuap Khiri Khan|TH|TH-77|Prachuap Airport|11.788|99.805|9|small|0
VTBS|BKK|Bangkok|TH|TH-10|Suvarnabhumi Airport|13.681|100.747|6|large|1
VTBU|UTP|Rayong|TH|TH-21|U-Tapao–Rayong–Pattaya International Airport|12.680|101.005|3|large|1
VTCC|CNX|Chiang Mai|TH|TH-50|Chiang Mai International Airport|18.767|98.963|1|large|1
VTCH|HGN|Mae Hong Son|TH|TH-58|Mae Hong Son Airport|19.301|97.976|3|medium|1
VTCL|LPT||TH|TH-52|Lampang Airport|18.271|99.504|5|medium|1
VTCN|NNT||TH|TH-55|Nan Airport|18.808|100.783|3|medium|1
VTCP|PRH||TH|TH-54|Phrae Airport|18.132|100.165|4|medium|0
VTCS||Mae Sariang|TH|TH-58|Mae Sariang Airport|18.181|97.931|9|small|0
VTCT|CEI|Chiang Rai|TH|TH-57|Mae Fah Luang - Chiang Rai International Airport|19.952|99.883|3|large|1
VTPB|PHY||TH|TH-67|Phetchabun Airport|16.676|101.195|4|medium|1
VTPH|HHQ|Hua Hin|TH|TH-76|Hua Hin Airport|12.636|99.951|4|medium|1
VTPM|MAQ||TH|TH-63|Mae Sot Airport|16.700|98.545|3|medium|1
VTPN|||TH|TH-60|Nakhon Sawan Airport|15.673|100.137|9|small|0
VTPO|THS||TH|TH-64|Sukhothai Airport|17.238|99.818|5|medium|1
VTPP|PHS|Phitsanulok|TH|TH-65|Phitsanulok Airport|16.783|100.279|2|medium|1
VTPT|TKT||TH|TH-63|Tak Airport|16.896|99.253|4|medium|0
VTSA|||TH|TH-91|Khoun Khan Airport|6.661|100.080|9|small|0
VTSB|URT|Surat Thani|TH|TH-84|Surat Thani Airport|9.133|99.136|4|medium|1
VTSC|NAW||TH|TH-96|Narathiwat Airport|6.520|101.743|4|medium|1
VTSE|CJM|Chumphon|TH|TH-86|Chumphon Airport|10.711|99.362|2|medium|1
VTSF|NST|Nakhon Si Thammarat|TH|TH-80|Nakhon Si Thammarat Airport|8.540|99.945|4|medium|1
VTSG|KBV|Krabi|TH|TH-81|Krabi International Airport|8.096|98.989|5|large|1
VTSH|SGZ||TH|TH-90|Songkhla Airport|7.187|100.608|6|medium|0
VTSK|PAN||TH|TH-94|Pattani Airport|6.785|101.154|4|medium|0
VTSM|USM|Na Thon (Ko Samui Island)|TH|TH-84|Samui International Airport|9.548|100.062|2|large|1
VTSN||Nakhon Si Thammarat|TH|TH-80|Cha Eian Airport|8.471|99.956|9|medium|0
VTSP|HKT|Phuket|TH|TH-83|Phuket International Airport|8.113|98.317|3|large|1
VTSR|UNN|Ranong|TH|TH-85|Ranong Airport|9.778|98.586|3|medium|1
VTSS|HDY|Hat Yai|TH|TH-90|Hat Yai International Airport|6.933|100.393|1|large|1
VTST|TST|Trang|TH|TH-92|Trang Airport|7.509|99.617|4|medium|1
VTSY|BTZ|Betong|TH|TH-95|Betong International Airport|5.790|101.150|4|medium|0
VTUD|UTH|Udon Thani|TH|TH-41|Udon Thani International Airport|17.386|102.789|4|large|1
VTUI|SNO||TH|TH-47|Sakon Nakhon Airport|17.195|104.119|5|medium|1
VTUK|KKC|Khon Kaen|TH|TH-40|Khon Kaen Airport|16.467|102.784|3|medium|1
VTUL|LOE||TH|TH-42|Loei Airport|17.439|101.722|4|medium|1
VTUN||Nakhon Ratchasima|TH|TH-30|Khorat Airport|14.935|102.079|9|small|0
VTUO|BFV|Buriram|TH|TH-31|Buri Ram Airport|15.229|103.253|3|medium|1
VTUQ|NAK|Chaloem Phra Kiat|TH|TH-30|Nakhon Ratchasima Airport|14.950|102.313|4|medium|0
VTUU|UBP|Ubon Ratchathani|TH|TH-34|Ubon Ratchathani Airport|15.251|104.870|2|medium|1
VTUV|ROI|Roi Et|TH|TH-45|Roi Et Airport|16.117|103.774|4|medium|1
VTUW|KOP|Nakhon Phanom|TH|TH-48|Nakhon Phanom Airport|17.384|104.643|3|medium|1
VVCI|HPH|Haiphong (Hai An)|VN|VN-RRD|Cat Bi International Airport|20.817|106.724|3|large|1
VVCR|CXR|Nha Trang/nha Trang aiurportCam Ranh|VN|VN-SCC|Cam Ranh International Airport / Cam Ranh Air Base|11.998|109.219|2|large|1
VVCT|VCA|Can Tho|VN|VN-SW|Can Tho International Airport|10.083|105.709|3|large|1
VVDL|DLI|Da Lat|VN|VN-CH|Lien Khuong Airport|11.751|108.367|6|medium|1
VVDN|DAD|Da Nang|VN|VN-SCC|Da Nang International Airport|16.044|108.199|5|large|1
VVNB|HAN|Hanoi (Soc Son)|VN|VN-RRD|Noi Bai International Airport|21.221|105.807|0|large|1
VVPB|HUI|Huế|VN|VN-NC|Phu Bai International Airport|16.401|107.704|1|large|1
VVPK|PXU|Pleiku|VN|VN-CH|Pleiku Airport|14.005|108.017|9|medium|1
VVPQ|PQC|Phu Quoc Island|VN|VN-SW|Phú Quốc International Airport|10.170|103.994|4|large|1
VVTS|SGN|Ho Chi Minh City|VN|VN-SE|Tan Son Nhat International Airport|10.819|106.652|1|large|1
VVVD|VDO|Van Don|VN|VN-NE|Van Don International Airport|21.121|107.415|4|medium|1
VVVH|VII|Vinh|VN|VN-NC|Vinh Airport|18.738|105.671|9|medium|1
VYMD|MDL|Mandalay|MM|MM-04|Mandalay International Airport|21.702|95.978|1|large|1
VYNT|NYT|Naypyitaw|MM|MM-04|Nay Pyi Taw International Airport|19.624|96.201|2|large|1
VYSW|AKY|Sittwe|MM|MM-16|Sittwe Airport|20.133|92.871|9|medium|1
VYYY|RGN|Yangon|MM|MM-06|Yangon International Airport|16.907|96.133|1|large|1
WAAA|UPG|Makassar|ID|ID-SN|Sultan Hasanuddin International Airport|-5.076|119.554|0|large|1
WABB|BIK|Biak|ID|ID-PA|Frans Kaisiepo Airport|-1.190|136.108|0|medium|1
WABI|NBX|Nabire|ID|ID-PT|Douw Aturure Airport|-3.398|135.393|9|medium|0
WABN|KOX|Bareri|ID|ID-PA|Bareri Airport|-2.982|137.784|9|small|0
WABO|ZRI|Serui|ID|ID-PA|Stevanus Rumbewas Airport|-1.828|136.062|9|medium|0
WABP||Burumeso|ID|ID-PA|Burumeso Airstrip|-2.353|137.998|2|small|0
WADD|DPS|Kuta, Badung|ID|ID-BA|Denpasar I Gusti Ngurah Rai International Airport|-8.748|115.167|1|large|1
WADL|LOP|Mataram (Pujut, Lombok Tengah)|ID|ID-NB|Lombok International Airport|-8.760|116.278|3|large|1
WADY|BWX|Rogojampi, Banyuwangi|ID|ID-JI|Banyuwangi Airport|-8.310|114.340|6|small|1
WAHQ|SOC|Surakarta|ID|ID-JT|Adisoemarmo International Airport|-7.516|110.757|4|large|1
WAHS|SRG|Semarang|ID|ID-JT|Jenderal Ahmad Yani Airport|-6.971|110.373|2|large|1
WAJI|ZRM|Sarmi|ID|ID-PA|Mararena Sarmi Airport|-1.873|138.753|9|small|0
WAJJ|DJJ|Sentani|ID|ID-PA|Dortheys Hiyo Eluay International Airport|-2.580|140.520|3|large|1
WAJW||Okyap|ID|ID-PP|Okyap Airstrip|-4.743|140.848|9|small|1
WAKK|MKQ|Merauke|ID|ID-PS|Mopah International Airport|-8.524|140.420|3|medium|1
WAKT|TMH|Tanah Merah|ID|ID-PS|Tanah Merah Airport|-6.097|140.304|9|medium|1
WALL|BPN|Balikpapan|ID|ID-KI|Sultan Aji Muhammad Sulaiman Sepinggan International Airport|-1.268|116.895|1|large|1
WAMG|GTO|Gorontalo|ID|ID-GO|Jalaluddin Airport|0.637|122.850|9|small|1
WAMH|NAH|Tabukan Utara, Sangihe Islands|ID|ID-SA|Naha Airport|3.685|125.527|9|medium|1
WAMI|LKM|Lolak|ID|ID-SA|Bolaang Mongondow Airport|0.889|124.034|9|small|1
WAMM|MDC|Manado|ID|ID-SA|Sam Ratulangi International Airport|1.549|124.926|1|large|1
WAMN|MNA|Karakelong Island|ID|ID-SA|Melangguane Airport|4.010|126.673|3|small|0
WAMP|MWS|Morowali|ID|ID-ST|Indonesia Morowali Industrial Park (IMIP) Airport|-2.799|122.141|9|small|0
WAOO|BDJ|Banjarbaru|ID|ID-KS|Syamsudin Noor International Airport|-3.440|114.761|2|large|1
WAPA|AHI|Amahai|ID|ID-MA|Amahai Airport|-3.348|128.927|9|small|0
WAPI|SXK|Saumlaki-Yamdena Island|ID|ID-MA|Saumlaki/Olilit Airport|-7.989|131.306|9|small|0
WAPN|NAM|Namniwel|ID|ID-MA|Namniwel Airport|-3.143|126.976|9|medium|1
WAPP|AMQ|Ambon|ID|ID-MA|Pattimura International Airport|-3.710|128.089|1|large|1
WAPR|NAM|Namlea|ID|ID-MA|Namlea Airport|-3.237|127.100|9|small|0
WAQQ|TRK|Tarakan|ID|ID-KU|Juwata International Airport / Suharnoko Harbani AFB|3.325|117.564|3|medium|1
WARR|SUB|Surabaya|ID|ID-JI|Juanda International Airport|-7.380|112.787|2|large|1
WASF|FKQ|Fakfak|ID|ID-PB|Fakfak Airport|-2.921|132.267|9|medium|1
WASK|KNG|Kaimana|ID|ID-PB|Utarom Airport|-3.645|133.695|9|medium|1
WASS|SOQ|Sorong|ID|ID-PB|Domine Eduard Osok Airport|-0.894|131.287|9|medium|1
WATT|KOE|Kupang|ID|ID-NT|El Tari Airport|-10.172|123.671|0|medium|1
WAYY|TIM|Timika|ID|ID-PT|Mozes Kilangin Airport|-4.530|136.887|2|medium|1
WBGB|BTU|Bintulu|MY|MY-13|Bintulu Airport|3.124|113.020|2|medium|1
WBGG|KCH|Kuching|MY|MY-13|Kuching International Airport|1.487|110.353|1|large|1
WBGR|MYY|Miri|MY|MY-13|Miri Airport|4.322|113.987|4|medium|1
WBGS|SBW|Sibu|MY|MY-13|Sibu Airport|2.262|111.985|3|medium|1
WBKK|BKI|Kota Kinabalu|MY|MY-12|Kota Kinabalu International Airport|5.933|116.049|3|large|1
WBKL|LBU|Labuan|MY|MY-15|Labuan Airport|5.302|115.248|6|medium|1
WBKS|SDK|Sandakan|MY|MY-12|Sandakan Airport|5.901|118.059|2|medium|1
WBKT|KUD|Kudat|MY|MY-12|Kudat Airport|6.924|116.837|3|small|1
WBKW|TWU|Tawau|MY|MY-12|Tawau Airport|4.313|118.122|3|medium|1
WBSB|BWN|Bandar Seri Begawan|BN|BN-BM|Brunei International Airport|4.944|114.928|1|large|1
WIAM||Gilgal|ID|ID-KB|Gilgal Airstrip|0.458|111.071|9|small|0
WIAS||Lokok|ID|ID-KB|Lokok Airstrip|1.022|110.051|9|small|0
WIBB|PKU|Pekanbaru|ID|ID-RI|Sultan Syarif Kasim II International Airport / Roesmin Nurjadin AFB|0.459|101.444|3|medium|1
WIDD|BTH|Batam|ID|ID-KR|Hang Nadim International Airport|1.121|104.119|5|large|1
WIDN|TNJ|Tanjung Pinang-Bintan Island|ID|ID-KR|Raja Haji Fisabilillah International Airport|0.924|104.533|3|medium|1
WIEE|PDG|Padang (Katapiang)|ID|ID-SB|Minangkabau International Airport|-0.786|100.280|2|large|1
WIHH|HLP|Jakarta|ID|ID-JK|Halim Perdanakusuma International Airport|-6.267|106.890|6|large|1
WIII|CGK|Jakarta|ID|ID-BT|Soekarno-Hatta International Airport|-6.126|106.656|1|large|1
WIKK|PGK|Pangkal Pinang|ID|ID-BB|Depati Amir Airport|-2.162|106.139|9|medium|1
WILL|TKG|Bandar Lampung|ID|ID-LA|Radin Inten II International Airport|-5.247|105.183|3|medium|1
WIMB|GNS|Gunungsitoli|ID|ID-SU|Binaka Airport|1.166|97.705|9|medium|1
WIMG|GYO|Kabupaten Gayo Lues|ID|ID-AC|Blangkejeren Airport|3.945|97.360|9|small|0
WIMM|KNO|Beringin|ID|ID-SU|Kualanamu International Airport|3.638|98.871|2|large|1
WIMN|DTB|Siborong-Borong|ID|ID-SU|Silangit Airport|2.260|98.992|6|small|1
WIMS|FLZ|Sibolga (Pinangsori)|ID|ID-SU|Dr. Ferdinand Lumban Tobing Airport|1.557|98.887|9|medium|1
WIOI||Sinkawang-Borneo Island|ID|ID-KB|Singkawang Airport|1.076|109.688|9|small|0
WIOK|KTG|Ketapang|ID|ID-KB|Rahadi Osman Airport|-1.817|109.963|9|medium|1
WIOO|PNK|Pontianak|ID|ID-KB|Supadio International Airport|-0.152|109.404|3|large|1
WIOS|SQG|Sintang|ID|ID-KB|Tebelian Airport|-0.045|111.458|9|medium|1
WIPP|PLM|Palembang|ID|ID-SS|Sultan Mahmud Badaruddin II Airport|-2.898|104.698|2|medium|1
WIPY|PXA|Bentayan|ID|ID-SS|Atung Bungsu Airport|-4.022|103.379|3|small|0
WITT|BTJ|Banda Aceh|ID|ID-AC|Sultan Iskandar Muda International Airport|5.525|95.420|9|large|1
WMAU|MEP|Mersing|MY|MY-01|Mersing Airport|2.389|103.874|4|small|0
WMBA|SWY|Sitiawan|MY|MY-08|Sitiawan Airport|4.222|100.699|3|small|0
WMKA|AOR|Alor Satar|MY|MY-02|Sultan Abdul Halim Airport|6.190|100.398|4|medium|1
WMKB|BWH|Butterworth|MY|MY-07|RMAF Butterworth Air Base|5.466|100.391|6|medium|0
WMKC|KBR|Kota Baharu|MY|MY-03|Sultan Ismail Petra Airport|6.167|102.293|3|medium|1
WMKD|KUA|Kuantan|MY|MY-06|Kuantan Airport|3.775|103.209|3|medium|1
WMKE|KTE|Kerteh|MY|MY-11|Kerteh Airport|4.537|103.427|4|medium|0
WMKI|IPH|Ipoh|MY|MY-08|Sultan Azlan Shah Airport|4.567|101.092|5|large|1
WMKJ|JHB|Johor Bahru|MY|MY-01|Senai International Airport|1.641|103.670|5|large|1
WMKK|KUL|Sepang|MY|MY-10|Kuala Lumpur International Airport|2.746|101.710|2|large|1
WMKL|LGK|Langkawi|MY|MY-02|Langkawi International Airport|6.330|99.729|5|large|1
WMKM|MKZ|Malacca|MY|MY-04|Malacca International Airport|2.266|102.253|3|medium|1
WMKN|TGG|Kuala Terengganu|MY|MY-11|Sultan Mahmud Airport|5.383|103.103|2|medium|1
WMKP|PEN|Penang|MY|MY-07|Penang International Airport|5.296|100.276|3|large|1
WMSA|SZB|Subang|MY|MY-10|Sultan Abdul Aziz Shah International Airport|3.131|101.549|6|large|1
WPDL|DIL|Dili|TL|TL-DI|Presidente Nicolau Lobato International Airport|-8.547|125.525|9|large|1
WPEC|BCH|Baucau|TL|TL-BA|Baucau Airport|-8.486|126.400|9|medium|1
WSAP|QPG|Paya Lebar|SG|SG-04|Paya Lebar Air Base|1.360|103.910|6|medium|0
WSSL|XSP|Seletar|SG|SG-02|Seletar Airport|1.416|103.867|6|medium|1
WSSS|SIN|Singapore|SG|SG-04|Singapore Changi Airport|1.350|103.994|0|large|1
YABA|ALH|Albany|AU|AU-WA|Albany Airport|-34.943|117.809|2|medium|1
YAMB|||AU|AU-QLD|RAAF Base Amberley|-27.635|152.711|5|medium|0
YARG|GYL||AU|AU-WA|Argyle Airport|-16.637|128.451|4|small|0
YAYE|AYQ|Yulara|AU|AU-NT|Ayers Rock Connellan Airport|-25.186|130.977|2|medium|1
YBAF||Brisbane|AU|AU-QLD|Brisbane Archerfield Airport|-27.572|153.004|9|small|0
YBAS|ASP|Alice Springs|AU|AU-NT|Alice Springs Airport|-23.807|133.903|0|medium|1
YBBN|BNE|Brisbane|AU|AU-QLD|Brisbane International Airport|-27.384|153.117|1|large|1
YBCG|OOL|Gold Coast|AU|AU-QLD|Gold Coast Airport|-28.166|153.507|4|large|1
YBCS|CNS|Cairns|AU|AU-QLD|Cairns International Airport|-16.879|145.749|0|large|1
YBCV|CTL|Charleville|AU|AU-QLD|Charleville Airport|-26.413|146.262|2|medium|1
YBDV|BVI||AU|AU-QLD|Birdsville Airport|-25.897|139.348|1|medium|1
YBHI|BHQ|Broken Hill|AU|AU-NSW|Broken Hill Airport|-32.001|141.472|2|medium|1
YBHM|HTI|Hamilton Island|AU|AU-QLD|Hamilton Island Airport|-20.358|148.952|3|medium|1
YBLN|BQB|Busselton|AU|AU-WA|Busselton Margaret River Regional Airport|-33.687|115.400|3|small|1
YBMA|ISA|Mount Isa|AU|AU-QLD|Mount Isa Airport|-20.666|139.488|1|medium|1
YBMK|MKY|Mackay|AU|AU-QLD|Mackay Airport|-21.171|149.183|4|medium|1
YBNA|BNK|Ballina|AU|AU-NSW|Ballina Byron Gateway Airport|-28.833|153.561|4|medium|1
YBOK|OKY||AU|AU-QLD|Oakey Army Aviation Centre|-27.409|151.737|9|medium|1
YBPN|PPP|Proserpine|AU|AU-QLD|Proserpine Whitsunday Coast Airport|-20.494|148.554|5|medium|1
YBRK|ROK|Rockhampton|AU|AU-QLD|Rockhampton Airport|-23.380|150.475|0|medium|1
YBRM|BME|Broome|AU|AU-WA|Broome International Airport|-17.949|122.228|0|large|1
YBSU|MCY|Maroochydore|AU|AU-QLD|Sunshine Coast Airport|-26.593|153.083|3|large|1
YBTL|TSV|Townsville|AU|AU-QLD|Townsville Airport / RAAF Base Townsville|-19.253|146.767|2|medium|1
YBUD|BDB|Bundaberg|AU|AU-QLD|Bundaberg Airport|-24.905|152.323|2|medium|1
YBWP|WEI|Weipa|AU|AU-QLD|Weipa Airport|-12.677|141.923|2|medium|1
YBWW|WTB|Toowoomba|AU|AU-QLD|Toowoomba Wellcamp Airport|-27.558|151.793|3|large|1
YBWX|BWB||AU|AU-WA|Barrow Island Airport|-20.864|115.406|3|small|0
YCAR|CVQ|Carnarvon|AU|AU-WA|Carnarvon Airport|-24.884|113.666|2|medium|1
YCAS|CSI||AU|AU-NSW|Casino Airport|-28.881|153.061|3|small|0
YCBA|CAZ||AU|AU-NSW|Cobar Airport|-31.538|145.794|1|medium|1
YCBB|COJ||AU|AU-NSW|Coonabarabran Airport|-31.332|149.267|4|medium|0
YCBP|CPD|Coober Pedy|AU|AU-SA|Coober Pedy Airport|-29.038|134.722|2|medium|1
YCCY|CNJ|Cloncurry|AU|AU-QLD|Cloncurry Airport|-20.669|140.504|4|medium|1
YCDU|CED||AU|AU-SA|Ceduna Airport|-32.131|133.710|2|medium|1
YCFS|CFS|Coffs Harbour|AU|AU-NSW|Coffs Harbour Airport|-30.321|153.116|2|medium|1
YCIN|DCN|Derby|AU|AU-WA|RAAF Base Curtin|-17.581|123.828|3|medium|0
YCNM|CNB||AU|AU-NSW|Coonamble Airport|-30.981|148.378|3|medium|1
YCOM|OOM|Cooma|AU|AU-NSW|Cooma Snowy Mountains Airport|-36.300|148.972|4|medium|1
YDBY|DRB|Derby|AU|AU-WA|Derby Airport|-17.372|123.662|5|medium|0
YEML|EMD|Emerald|AU|AU-QLD|Emerald Airport|-23.567|148.179|3|medium|1
YESP|EPR|Esperance|AU|AU-WA|Esperance Airport|-33.684|121.823|2|medium|1
YFRT|FOS||AU|AU-WA|Forrest Airport|-30.837|128.113|0|medium|0
YGEL|GET|Moonyoonooka|AU|AU-WA|Geraldton Airport|-28.796|114.707|2|medium|1
YGFN|GFN|Grafton|AU|AU-NSW|Clarence Valley Regional Airport|-29.755|153.031|4|medium|0
YGLA|GLT|Gladstone|AU|AU-QLD|Gladstone Airport|-23.870|151.225|4|medium|1
YGTE|GTE|Groote Eylandt|AU|AU-NT|Groote Eylandt Airport|-13.972|136.459|3|medium|1
YGTH|GFF|Griffith|AU|AU-NSW|Griffith Airport|-34.251|146.067|2|medium|1
YHBA|HVB|Hervey Bay|AU|AU-QLD|Hervey Bay Airport|-25.320|152.881|6|medium|1
YHID|HID|Horn|AU|AU-QLD|Horn Island Airport|-10.586|142.293|0|medium|1
YHUG|HGD|Hughenden|AU|AU-QLD|Hughenden Airport|-20.815|144.225|4|small|1
YKRY|KGY||AU|AU-QLD|Kingaroy Airport|-26.581|151.840|3|medium|0
YKSC|KGC||AU|AU-SA|Kingscote Airport|-35.714|137.521|6|medium|1
YLEC|LGH||AU|AU-SA|Leigh Creek Airport|-30.598|138.426|3|medium|0
YLHI|LDH|Lord Howe Island|AU|AU-NSW|Lord Howe Island Airport|-31.538|159.075|1|small|1
YLIS|LSY|Lismore|AU|AU-NSW|Lismore Airport|-28.831|153.258|5|medium|1
YLRE|LRE|Longreach|AU|AU-QLD|Longreach Airport|-23.432|144.277|1|medium|1
YMAV|AVV|Geelong/Melbourne|AU|AU-VIC|Melbourne Avalon International Airport|-38.040|144.467|5|large|1
YMAY|ABX|East Albury|AU|AU-NSW|Albury Airport|-36.067|146.959|5|medium|1
YMDG|DGE|Mudgee|AU|AU-NSW|Mudgee Airport|-32.565|149.609|4|medium|0
YMEK|MKR||AU|AU-WA|Meekatharra Airport|-26.612|118.548|1|medium|1
YMEN|MEB|Essendon Fields|AU|AU-VIC|Melbourne Essendon Airport|-37.728|144.902|7|medium|1
YMER|MIM|Merimbula|AU|AU-NSW|Merimbula Airport|-36.909|149.901|3|medium|1
YMES|||AU|AU-VIC|RAAF Base East Sale|-38.099|147.149|9|medium|0
YMHB|HBA|Hobart (Cambridge)|AU|AU-TAS|Hobart International Airport|-42.837|147.513|0|large|1
YMIA|MQL|Mildura|AU|AU-VIC|Mildura Airport|-34.229|142.086|2|medium|1
YMLT|LST|Launceston (Western Junction)|AU|AU-TAS|Launceston Airport|-41.545|147.211|3|medium|1
YMMB|MBW|Melbourne|AU|AU-VIC|Melbourne Moorabbin Airport|-37.978|145.100|9|medium|1
YMMI|WUI|Murrin Murrin|AU|AU-WA|Murrin Murrin Airport|-28.705|121.891|9|small|0
YMML|MEL|Melbourne|AU|AU-VIC|Melbourne Airport|-37.671|144.838|1|large|1
YMOR|MRZ|Moree|AU|AU-NSW|Moree Airport|-29.499|149.845|2|medium|1
YMTG|MGB|Mount Gambier|AU|AU-SA|Mount Gambier Airport|-37.744|140.781|2|medium|1
YNAR|NRA|Narrandera|AU|AU-NSW|Narrandera Airport|-34.702|146.512|4|medium|1
YNBR|NAA|Narrabri|AU|AU-NSW|Narrabri Airport|-30.319|149.827|4|medium|1
YNTN|NTN|Normanton|AU|AU-QLD|Normanton Airport|-17.684|141.070|2|medium|1
YNWN|ZNE|Newman|AU|AU-WA|Newman Airport|-23.418|119.803|3|medium|1
YOLD|OLP|Olympic Dam|AU|AU-SA|Olympic Dam Airport|-30.484|136.877|4|small|1
YPAD|ADL|Adelaide|AU|AU-SA|Adelaide International Airport|-34.948|138.533|1|large|1
YPBH|||AU|AU-VIC|Peterborough Airport|-38.607|142.904|9|small|0
YPBO|PBO|Paraburdoo|AU|AU-WA|Paraburdoo Airport|-23.171|117.745|2|medium|1
YPCC|CCK|West Island|CC|CC-U-A|Cocos (Keeling) Islands Airport|-12.192|96.834|0|large|1
YPDN|DRW|Darwin|AU|AU-NT|Darwin International Airport / RAAF Darwin|-12.415|130.882|0|large|1
YPEA||Bullsbrook|AU|AU-WA|RAAF Base Pearce|-31.668|116.015|5|medium|0
YPED||Adelaide|AU|AU-SA|RAAF Base Edinburgh|-34.706|138.616|9|medium|0
YPFT|||AU|AU-NSW|Cooma/Polo Flat Airport|-36.228|149.150|9|small|0
YPGV|GOV|Nhulunbuy|AU|AU-NT|Gove Airport|-12.269|136.818|1|medium|1
YPJT|JAD|Perth|AU|AU-WA|Perth Jandakot Airport|-32.097|115.881|6|medium|0
YPKA|KTA|Karratha|AU|AU-WA|Karratha Airport|-20.712|116.773|6|medium|1
YPKG|KGI|Broadwood|AU|AU-WA|Kalgoorlie Boulder Airport|-30.792|121.465|1|medium|1
YPKU|KNX|Kununurra|AU|AU-WA|East Kimberley Regional (Kununurra) Airport|-15.778|128.708|2|medium|1
YPLM|LEA|Exmouth|AU|AU-WA|Learmonth Airport|-22.235|114.090|0|medium|1
YPMQ|PQQ|Port Macquarie|AU|AU-NSW|Port Macquarie Airport|-31.436|152.863|4|medium|1
YPPD|PHE|Port Hedland|AU|AU-WA|Port Hedland International Airport|-20.383|118.630|2|large|1
YPPF||Adelaide|AU|AU-SA|Adelaide Parafield Airport|-34.793|138.633|9|small|0
YPPH|PER|Perth|AU|AU-WA|Perth International Airport|-31.940|115.967|0|large|1
YPTN|KTR||AU|AU-NT|Tindal Airport|-14.521|132.378|2|medium|0
YPWR|UMR|Woomera|AU|AU-SA|Woomera Airfield|-31.144|136.817|0|small|0
YPXM|XCH|Flying Fish Cove|CX|CX-U-A|Christmas Island International Airport|-10.450|105.691|2|medium|1
YRMD|RCM||AU|AU-QLD|Richmond Airport|-20.702|143.115|2|small|1
YSBK|BWU|Sydney|AU|AU-NSW|Sydney Bankstown Airport|-33.924|150.991|9|medium|0
YSCB|CBR|Canberra|AU|AU-ACT|Canberra Airport|-35.307|149.195|2|medium|1
YSCN|CDU|Cobbitty|AU|AU-NSW|Camden Airport|-34.038|150.686|9|medium|0
YSDU|DBO|Dubbo|AU|AU-NSW|Dubbo City Regional Airport|-32.217|148.575|2|medium|1
YSNF|NLK|Burnt Pine|NF|NF-U-A|Norfolk Island International Airport|-29.042|167.939|0|medium|1
YSNW|NOA|Nowra Hill|AU|AU-NSW|Naval Air Station Nowra - HMAS Albatross|-34.947|150.542|3|medium|0
YSRI|XRH|Richmond|AU|AU-NSW|RAAF Base Richmond|-33.605|150.783|5|medium|0
YSSY|SYD|Sydney (Mascot)|AU|AU-NSW|Sydney Kingsford Smith International Airport|-33.946|151.177|0|large|1
YSTW|TMW|Tamworth|AU|AU-NSW|Tamworth Airport|-31.078|150.845|3|medium|1
YSWG|WGA|Forest Hill|AU|AU-NSW|Wagga Wagga Airport|-35.163|147.468|3|medium|1
YSWS|WSI|Sydney|AU|AU-NSW|Western Sydney International (Nancy-Bird Walton) Airport|-33.883|150.713|5|large|1
YTEF|TEF||AU|AU-WA|Telfer Airport|-21.715|122.229|2|medium|0
YTNK|TCA|Tennant Creek|AU|AU-NT|Tennant Creek Airport|-19.634|134.183|1|medium|1
YTRE|TRO|Taree|AU|AU-NSW|Taree Airport|-31.889|152.514|3|medium|0
YWGT|WGT|Laceby|AU|AU-VIC|Wangaratta Airport|-36.418|146.307|3|medium|0
YWHA|WYA|Whyalla|AU|AU-SA|Whyalla Airport|-33.059|137.514|2|medium|1
YWLM|NTL|Williamtown|AU|AU-NSW|Newcastle Airport|-32.796|151.835|3|large|1
ZBAA|PEK|Beijing|CN|CN-11|Beijing Capital International Airport|40.077|116.597|0|large|1
ZBAD|PKX|Beijing|CN|CN-11|Beijing Daxing International Airport|39.501|116.414|4|large|1
ZBDS|DSN|Ordos|CN|CN-15|Ordos Ejin Horo International Airport|39.494|109.860|8|large|1
ZBHH|HET|Hohhot|CN|CN-15|Hohhot Shengle International Airport|40.480|111.573|2|large|1
ZBSJ|SJW|Shijiazhuang|CN|CN-13|Shijiazhuang Zhengding International Airport|38.281|114.697|3|large|1
ZBTJ|TSN|Tianjin|CN|CN-12|Tianjin Binhai International Airport|39.124|117.346|3|large|1
ZBYN|TYN|Taiyuan|CN|CN-14|Taiyuan Wusu International Airport|37.747|112.628|1|large|1
ZGCS||Changsha (Tianxin)|CN|CN-43|Changsha Datuopu Airport / Changsha Air Base|28.069|112.957|9|medium|0
ZGDY|DYG|Zhangjiajie (Yongding)|CN|CN-43|Zhangjiajie Hehua International Airport|29.105|110.443|3|large|1
ZGGG|CAN|Guangzhou (Huadu)|CN|CN-44|Guangzhou Baiyun International Airport|23.392|113.299|3|large|1
ZGHA|CSX|Changsha (Changsha)|CN|CN-43|Changsha Huanghua International Airport|28.189|113.220|2|large|1
ZGKL|KWL|Guilin (Lingui)|CN|CN-45|Guilin Liangjiang International Airport|25.220|110.040|2|large|1
ZGNN|NNG|Nanning (Jiangnan)|CN|CN-45|Nanning Wuxu International Airport|22.598|108.182|1|large|1
ZGOW|SWA|Jieyang (Rongcheng)|CN|CN-44|Jieyang Chaoshan International Airport|23.552|116.503|2|large|1
ZGSZ|SZX|Shenzhen|CN|CN-44|Shenzhen Bao'an International Airport|22.639|113.803|5|large|1
ZGZJ|ZHA|Zhanjiang|CN|CN-44|Zhanjiang Wuchuan International Airport|21.482|110.590|9|large|1
ZHCC|CGO|Zhengzhou|CN|CN-41|Zhengzhou Xinzheng International Airport|34.526|113.849|2|large|1
ZHEC|EHU|Ezhou|CN|CN-42|Ezhou Huahu International Airport|30.341|115.039|4|large|1
ZHHH|WUH|Wuhan (Huangpi)|CN|CN-42|Wuhan Tianhe International Airport|30.775|114.214|1|large|1
ZJHK|HAK|Haikou (Meilan)|CN|CN-46|Haikou Meilan International Airport|19.935|110.459|3|large|1
ZJSY|SYX|Sanya (Tianya)|CN|CN-46|Sanya Phoenix International Airport|18.303|109.412|2|large|1
ZKPY|FNJ|Pyongyang|KP|KP-01|Pyongyang Sunan International Airport|39.224|125.670|2|large|1
ZLIC|INC|Yinchuan|CN|CN-64|Yinchuan Hedong International Airport|38.323|106.393|9|large|1
ZLJQ|JGN|Jiayuguan|CN|CN-62|Jiayuguan International Airport|39.859|98.339|9|large|1
ZLLL|LHW|Lanzhou (Yongdeng)|CN|CN-62|Lanzhou Zhongchuan International Airport|36.515|103.620|0|large|1
ZLSN|SIA|Xi'an (Baqiao)|CN|CN-61|Xi'an Xiguan Airport|34.377|109.120|9|medium|0
ZLXN|XNN|Haidong (Huzhu Tu Autonomous County)|CN|CN-63|Xining Caojiabao International Airport|36.528|102.040|9|large|1
ZLXY|XIY|Xi'an|CN|CN-61|Xi'an Xianyang International Airport|34.442|108.762|1|large|1
ZLYA|ENY|Yan'an (Baota)|CN|CN-61|Yan'an Nanniwan Airport|36.479|109.464|9|medium|1
ZMCK|UBN|Ulaanbaatar (Sergelen)|MN|MN-047|Ulaanbaatar Chinggis Khaan International Airport|47.647|106.820|6|large|1
ZMUB|ULN|Ulaanbaatar|MN|MN-1|Buyant-Ukhaa International Airport|47.843|106.767|0|large|0
ZPPP|KMG|Kunming|CN|CN-53|Kunming Changshui International Airport|25.110|102.937|1|large|1
ZSAM|XMN|Xiamen|CN|CN-35|Xiamen Gaoqi International Airport|24.544|118.127|1|large|1
ZSCN|KHN|Nanchang|CN|CN-36|Nanchang Changbei International Airport|28.865|115.903|9|large|1
ZSFZ|FOC|Fuzhou (Changle)|CN|CN-35|Fuzhou Changle International Airport|25.929|119.673|3|large|1
ZSGZ|KOW|Ganzhou|CN|CN-36|Ganzhou Huangjin Airport|25.853|114.779|9|small|1
ZSHC|HGH|Hangzhou|CN|CN-33|Hangzhou Xiaoshan International Airport|30.236|120.429|3|large|1
ZSJN|TNA|Jinan (Licheng)|CN|CN-37|Jinan Yaoqiang International Airport|36.857|117.216|2|large|1
ZSNB|NGB|Ningbo|CN|CN-33|Ningbo Lishe International Airport|29.827|121.462|4|large|1
ZSNJ|NKG|Nanjing|CN|CN-32|Nanjing Lukou International Airport|31.735|118.866|3|large|1
ZSNT|NTG|Nantong (Tongzhou)|CN|CN-32|Nantong Xingdong International Airport|32.074|120.980|9|medium|1
ZSOF|HFE|Hefei|CN|CN-34|Hefei Xinqiao International Airport|31.988|116.977|2|large|1
ZSPD|PVG|Shanghai (Pudong)|CN|CN-31|Shanghai Pudong International Airport|31.143|121.805|6|large|1
ZSQD|TAO|Qingdao (Jiaozhou)|CN|CN-37|Qingdao Jiaodong International Airport|36.362|120.088|1|large|1
ZSSS|SHA|Shanghai (Minhang)|CN|CN-31|Shanghai Hongqiao International Airport|31.198|121.334|0|large|1
ZSWZ|WNZ|Wenzhou (Longwan)|CN|CN-33|Wenzhou Longwan International Airport|27.911|120.853|3|large|1
ZSYT|YNT|Yantai|CN|CN-37|Yantai Penglai International Airport|37.660|120.978|3|large|1
ZUCK|CKG|Chongqing|CN|CN-50|Chongqing Jiangbei International Airport|29.712|106.652|2|large|1
ZUGY|KWE|Guiyang (Nanming)|CN|CN-52|Guiyang Longdongbao International Airport|26.542|106.804|3|large|1
ZULS|LXA|Shannan (Gonggar)|CN|CN-54|Lhasa Gonggar International Airport|29.298|90.912|9|large|1
ZUTF|TFU|Chengdu (Jianyang)|CN|CN-51|Chengdu Tianfu International Airport|30.313|104.441|5|large|1
ZUUU|CTU|Chengdu (Shuangliu)|CN|CN-51|Chengdu Shuangliu International Airport|30.558|103.946|1|large|1
ZWHM|HMI|Hami|CN|CN-65|Hami Airport|42.841|93.669|9|medium|1
ZWSH|KHG|Kashgar|CN|CN-65|Kashgar Laining International Airport|39.542|76.020|1|large|1
ZWTN|HTN|Hotan|CN|CN-65|Hotan Airport|37.039|79.865|9|medium|1
ZWWW|URC|Ürümqi|CN|CN-65|Ürümqi Tianshan International Airport|43.914|87.479|0|large|1
ZWYN|YIN|Ili (Yining / Ghulja)|CN|CN-65|Ili Yining International Airport|43.956|81.330|9|medium|1
ZYCC|CGQ|Changchun|CN|CN-22|Changchun Longjia International Airport|43.996|125.685|3|large|1
ZYHB|HRB|Harbin|CN|CN-23|Harbin Taiping International Airport|45.623|126.250|1|large|1
ZYQQ|NDG|Qiqihar|CN|CN-23|Qiqihar Sanjiazi Airport|47.230|123.914|9|large|1
ZYTL|DLC|Dalian (Ganjingzi)|CN|CN-21|Dalian Zhoushuizi International Airport|38.966|121.538|1|large|1
ZYTX|SHE|Shenyang|CN|CN-21|Shenyang Taoxian International Airport|41.640|123.484|1|large|1`

const STATIONS = (() => {
  const list = [], byIcao = new Map(), byIata = new Map()
  for (const line of STATIONS_TEXT.split('\n')) {
    const [icao, iata, city, country, region, name, lat, lon, priority, type, sched] = line.split('|')
    const o = { icao, iata, city, country, region, name, lat: Number(lat), lon: Number(lon), priority: Number(priority), type: `${type}_airport`, scheduled: sched === '1', site: name }
    list.push(o); byIcao.set(icao, o); if (iata && !byIata.has(iata)) byIata.set(iata, o)
  }
  return { list, byIcao, byIata }
})()

// City-centre coordinates for the places in the station list, from the GeoNames cities500 dump (https://download.geonames.org/export/dump/,
// licensed CC BY 4.0, https://creativecommons.org/licenses/by/4.0/, downloaded 2026-12-29). One line per folded "city|country|region":
// city|country|region|latitude|longitude, rounded to 4 decimals and kept only when within 150 km of that place's stations.
const CITY_COORDS_TEXT = `aalborg|DK|DK-81|57.048|9.9187
aarhus|DK|DK-82|56.1567|10.2108
aasiaat|GL|GL-QK|68.7087|-52.8637
abadan|IR|IR-06|30.3392|48.3043
abadeh|IR|IR-07|31.1608|52.6506
abakan|RU|RU-KK|53.7154|91.4259
abbeville|US|US-LA|29.9747|-92.1343
abbotsford|CA|CA-BC|49.058|-122.2526
abeche|TD|TD-OD|13.8292|20.8324
aberdeen|GB|GB-SCT|57.1437|-2.0981
aberdeen|US|US-MD|39.5096|-76.1641
aberdeen|US|US-MS|33.8251|-88.5437
aberdeen|US|US-SD|45.4647|-98.4865
abha|SA|SA-14|18.2164|42.5053
abidjan|CI|CI-AB|5.3544|-4.0017
abilene|US|US-TX|32.4487|-99.7331
abingdon|US|US-VA|36.7098|-81.9773
abong mbang|CM|CM-ES|3.9833|13.1833
abu dhabi|AE|AE-AZ|24.4512|54.397
abu simbel|EG|EG-ASN|22.3457|31.6162
abuja|NG|NG-FC|9.1806|7.1794
acapulco|MX|MX-GRO|16.8494|-99.9089
acarigua|VE|VE-P|9.5545|-69.1956
accra|GH|GH-AA|5.556|-0.1969
ad damazin|SD|SD-24|11.7891|34.3592
ad dammam|SA|SA-04|26.4344|50.1033
ad yaman|TR|TR-02|37.7644|38.2763
adam|OM|OM-DA|22.3793|57.5272
ada|US|US-OK|34.7745|-96.6783
addis ababa|ET|ET-AA|9.025|38.7469
adelaide|AU|AU-SA|-34.9287|138.5986
aden|YE|YE-AD|12.7796|45.0385
adrar|DZ|DZ-01|27.8743|-0.2939
adrian|US|US-MI|41.8976|-84.0372
afton|US|US-WY|42.7249|-110.9319
afyonkarahisar|TR|TR-03|38.7567|30.5433
agadez|NE|NE-1|16.9733|7.9911
agadir|MA|MA-09|30.4202|-9.5981
agartala|IN|IN-TR|23.8361|91.2794
agatti|IN|IN-LD|10.8352|72.1822
agen|FR|FR-NAQ|44.202|0.6206
agno|CH|CH-TI|45.9986|8.9003
agra|IN|IN-UP|27.1833|78.0167
agr|TR|TR-04|39.7147|43.0401
aguadilla|PR|PR-U-A|18.4275|-67.1541
aguascalientes|MX|MX-AGU|21.8826|-102.2843
aguni|JP|JP-47|26.5832|127.2291
agutaya|PH|PH-PLW|11.148|120.9417
ahmedabad|IN|IN-GJ|23.0258|72.5873
ahuano|EC|EC-N|-1.0587|-77.5459
ahvaz|IR|IR-06|31.319|48.6842
aigen im ennstal|AT|AT-6|47.521|14.142
aiken|US|US-SC|33.5604|-81.7195
ainsworth|US|US-NE|42.55|-99.8626
aioun el atrouss|MR|MR-02|16.6614|-9.6149
aitkin|US|US-MN|46.533|-93.7102
aix en provence|FR|FR-PAC|43.5283|5.4497
aizawl|IN|IN-MZ|23.7289|92.7179
ajaccio|FR|FR-COR|41.9189|8.7381
ajmer|IN|IN-RJ|26.4521|74.6387
akhisar|TR|TR-45|38.9185|27.8401
akiachak|US|US-AK|60.9094|-161.4314
akita|JP|JP-05|39.7167|140.1167
akjoujt|MR|MR-12|19.7416|-14.3853
aklavik|CA|CA-NT|68.2191|-135.0107
akola|IN|IN-MM|20.7096|76.9981
akron|US|US-CO|40.1605|-103.2144
akron|US|US-OH|41.0814|-81.519
aktau|KZ|KZ-MAN|43.6611|51.1739
aktobe|KZ|KZ-AKT|50.2797|57.2072
akulivik|CA|CA-QC|60.8006|-78.1993
akureyri|IS|IS-6|65.6835|-18.0878
akure|NG|NG-ON|7.2526|5.1931
akutan|US|US-AK|54.1343|-165.7751
al aaroui|MA|MA-02|35.0109|-3.0094
al ain|AE|AE-AZ|24.1917|55.7606
al ghaydah|YE|YE-MR|16.2079|52.176
al hazm|YE|YE-JA|16.1641|44.7769
al hoceima|MA|MA-01|35.2517|-3.9372
al kharj|SA|SA-01|24.1554|47.3346
al ula|SA|SA-03|26.6085|37.9232
al wajh|SA|SA-07|26.2309|36.4649
alabaster|US|US-AL|33.2443|-86.8164
alajero|ES|ES-CN|28.0621|-17.2407
alamogordo|US|US-NM|32.8995|-105.9603
alamosa|US|US-CO|37.4695|-105.87
albacete|ES|ES-CM|38.9942|-1.8564
albany|AU|AU-WA|-35.0269|117.8837
albany|US|US-GA|31.5785|-84.1557
albany|US|US-NY|42.6526|-73.7562
albany|US|US-OH|39.2276|-82.2024
albemarle|US|US-NC|35.3501|-80.2001
albert lea|US|US-MN|43.648|-93.3683
albertville|US|US-AL|34.2678|-86.2088
albert|FR|FR-HDF|50.0009|2.651
albion|US|US-NE|41.6908|-98.0037
albi|FR|FR-OCC|43.9298|2.148
albuquerque|US|US-NM|35.0845|-106.6511
alcantarilla|ES|ES-MC|37.9694|-1.2171
alencon|FR|FR-NOR|48.4348|0.0931
aleppo|SY|SY-HL|36.2012|37.1612
alesund|NO|NO-15|62.4723|6.1549
alexander bay|ZA|ZA-NC|-28.5961|16.4854
alexander city|US|US-AL|32.944|-85.9538
alexandria|EG|EG-ALX|31.2018|29.9158
alexandria|US|US-LA|31.3113|-92.4451
alexandria|US|US-MN|45.8852|-95.3775
alexandroupolis|GR|GR-A|40.85|25.8764
alflen|DE|DE-RP|50.1768|7.0395
algeciras|ES|ES-AN|36.1333|-5.4505
alghero|IT|IT-88|40.5597|8.3195
algiers|DZ|DZ-16|36.7323|3.0875
algona|US|US-IA|43.07|-94.233
alicante|ES|ES-VC|38.3452|-0.4815
alice springs|AU|AU-NT|-23.6975|133.8836
alice|US|US-TX|27.7523|-98.0697
alindao|CF|CF-BK|5.0267|21.2088
aliwal north|ZA|ZA-EC|-30.6937|26.7114
allahabad|IN|IN-UP|25.4448|81.8432
allendale|US|US-SC|33.0079|-81.3084
allentown|US|US-PA|40.6084|-75.4902
alliance|US|US-NE|42.1016|-102.8721
almagro|ES|ES-CM|38.8894|-3.7113
almaty|KZ|KZ-ALA|43.2525|76.9115
alma|US|US-GA|31.5394|-82.4624
alma|US|US-MI|43.3789|-84.6597
almeirim|BR|BR-PA|-1.5233|-52.5817
almeria|ES|ES-AN|36.8381|-2.4597
alnwick|GB|GB-ENG|55.4132|-1.7056
alofi|NU|NU-U-A|-19.0529|-169.9196
alpena|US|US-MI|45.0617|-83.4327
alpine|US|US-TX|30.3586|-103.6621
alpnach|CH|CH-OW|46.9423|8.2718
alt ntas|TR|TR-43|39.0056|29.458
alta floresta|BR|BR-MT|-9.8756|-56.0861
altamira|BR|BR-PA|-3.2033|-52.2064
alta|NO|NO-56|69.9689|23.2717
altenstadt|DE|DE-BY|47.8236|10.8748
altoona|US|US-PA|40.5187|-78.3947
alturas|US|US-CA|41.4871|-120.5435
altus|US|US-OK|34.6381|-99.334
alva|US|US-OK|36.805|-98.6672
am timan|TD|TD-SA|11.0433|20.2834
amagi|JP|JP-46|27.8167|128.9
amahai|ID|ID-MA|-3.3398|128.9198
amami|JP|JP-46|28.3769|129.4938
amarillo|US|US-TX|35.222|-101.8313
amasya|TR|TR-05|40.6533|35.8331
ambato|EC|EC-T|-1.2491|-78.6167
amberieu|FR|FR-ARA|45.9593|5.3516
ambon|ID|ID-MA|-3.6958|128.1833
ambrolauri|GE|GE-RL|42.5232|43.1498
amderma|RU|RU-NEN|69.7576|61.6655
americus|US|US-GA|32.0724|-84.2327
ames|US|US-IA|42.0347|-93.6199
amman|JO|JO-AM|31.9552|35.945
amravati|IN|IN-MM|20.9333|77.75
amritsar|IN|IN-PB|31.6223|74.8753
amsterdam|NL|NL-NH|52.374|4.8897
anacapri|IT|IT-72|40.5517|14.2123
anaconda|US|US-MT|46.1285|-112.9423
anadyr|RU|RU-CHU|64.7342|177.5103
analalava|MG|MG-M|-14.6333|47.75
anapolis|BR|BR-GO|-16.3267|-48.9528
anchorage|US|US-AK|61.2181|-149.9003
andahuaylas|PE|PE-APU|-13.6556|-73.3872
andenes|NO|NO-18|69.3143|16.1194
anderson|US|US-IN|40.1053|-85.6802
anderson|US|US-SC|34.5034|-82.6501
andijan|UZ|UZ-AN|40.7834|72.3507
andover|US|US-NJ|40.9859|-74.7421
andravida|GR|GR-G|37.9059|21.2694
andrews|US|US-NC|35.2017|-83.8241
andrezieux boutheon|FR|FR-ARA|45.5263|4.2602
andros town|BS|BS-NS|24.705|-77.7691
angel fire|US|US-NM|36.3931|-105.285
angelholm|SE|SE-M|56.2428|12.8622
angers|FR|FR-PDL|47.4716|-0.552
angleton|US|US-TX|29.1694|-95.4319
angola|US|US-IN|41.6348|-84.9994
angouleme|FR|FR-NAQ|45.65|0.1535
aniak|US|US-AK|61.5783|-159.5222
ankara|TR|TR-06|39.9199|32.8543
ankeny|US|US-IA|41.7297|-93.6058
ann arbor|US|US-MI|42.2776|-83.7409
annaba|DZ|DZ-23|36.9|7.7667
annecy|FR|FR-ARA|45.9088|6.1257
anniston|US|US-AL|33.6598|-85.8316
ansbach|DE|DE-BY|49.3048|10.5931
antakya|TR|TR-31|36.2066|36.1572
antalya|TR|TR-07|36.9081|30.6956
antananarivo|MG|MG-T|-18.9137|47.5361
anta|PE|PE-ANC|-9.357|-77.598
antigo|US|US-WI|45.1403|-89.1523
antofagasta|CL|CL-AN|-23.6509|-70.3975
antsirabe|MG|MG-T|-19.8659|47.0333
antwerp|BE|BE-VAN|51.2205|4.4003
anuradhapura|LK|LK-7|8.3122|80.4131
aomori|JP|JP-02|40.8167|140.7333
aoulef|DZ|DZ-01|26.9667|1.0833
apalachicola|US|US-FL|29.726|-84.9856
apia|WS|WS-AA|-13.8333|-171.7667
apple valley|US|US-CA|34.5008|-117.1859
appleton|US|US-MN|45.1969|-96.0198
appleton|US|US-WI|44.2619|-88.4154
aqaba|JO|JO-AQ|29.5267|35.0078
ar rayyan|QA|QA-RA|25.2919|51.4244
aracaju|BR|BR-SE|-10.9111|-37.0717
aracati|BR|BR-CE|-4.5617|-37.7697
aracatuba|BR|BR-SP|-21.2089|-50.4328
arad|RO|RO-AR|46.1833|21.3167
arakkonam|IN|IN-TN|13.0845|79.6705
aralsk|KZ|KZ-KZY|46.8017|61.6631
aranos|NA|NA-HA|-24.1413|19.1175
aransas pass|US|US-TX|27.9095|-97.15
araraquara|BR|BR-SP|-21.7944|-48.1756
arar|SA|SA-08|30.9753|41.0381
arauca|CO|CO-ARA|7.0847|-70.7591
araxa|BR|BR-MG|-19.5933|-46.9406
arba minch|ET|ET-SN|6.0333|37.55
arbil|IQ|IQ-AR|36.1912|44.0094
archangelsk|RU|RU-ARK|64.5461|40.5518
arctic bay|CA|CA-NU|73.0375|-85.1506
ardabil|IR|IR-24|38.2498|48.2933
ardmore|US|US-OK|34.1743|-97.1436
arequipa|PE|PE-ARE|-16.399|-71.5375
arezzo|IT|IT-52|43.4628|11.8807
arica|CL|CL-AP|-18.4755|-70.3006
arkadelphia|US|US-AR|34.1209|-93.0538
arlington|US|US-TX|32.7357|-97.1081
arlington|US|US-WA|48.1987|-122.1251
armenia|CO|CO-QUI|4.5366|-75.6726
armilla|ES|ES-AN|37.1439|-3.6253
arnhem|NL|NL-GE|51.98|5.9111
aroab|NA|NA-KA|-26.7974|19.6527
artesia|US|US-NM|32.8423|-104.4033
artigas|UY|UY-AR|-30.4043|-56.4693
artyom|RU|RU-PRI|43.3576|132.1914
arua|UG|UG-N|3.0201|30.9111
arusha|TZ|TZ-01|-3.3667|36.6833
arviat|CA|CA-NU|61.1088|-94.0585
arvidsjaur|SE|SE-BD|65.5903|19.1668
asahikawa|JP|JP-01|43.7706|142.3649
asheboro|US|US-NC|35.7079|-79.8136
asheville|US|US-NC|35.601|-82.554
ashgabat|TM|TM-S|37.95|58.3833
ashiya|JP|JP-40|33.8735|130.6539
ashland|US|US-WI|46.5924|-90.8838
ashtabula|US|US-OH|41.865|-80.7898
asmara|ER|ER-SK|15.3381|38.9318
asosa|ET|ET-BE|10.0667|34.5333
aspen|US|US-CO|39.1911|-106.8175
astana|KZ|KZ-AST|51.1801|71.446
astoria|US|US-OR|46.1879|-123.8312
astrakhan|RU|RU-AST|46.3497|48.0408
asuncion|PY|PY-11|-25.2865|-57.647
aswan|EG|EG-ASN|24.0908|32.8994
asyut|EG|EG-AST|27.181|31.1837
at tur|EG|EG-JS|28.2417|33.6222
atakpame|TG|TG-P|7.5333|1.1333
atalaya|PE|PE-UCA|-10.7307|-73.7587
ataq|YE|YE-SH|14.5377|46.8319
atar|MR|MR-07|20.5188|-13.0464
atbara|SD|SD-04|17.7022|33.9864
athens|US|US-GA|33.9609|-83.3779
athens|US|US-TN|35.4429|-84.593
athens|US|US-TX|32.2049|-95.8555
atlanta|US|US-GA|33.749|-84.388
atlanta|US|US-TX|33.1137|-94.1643
atlantic city|US|US-NJ|39.3642|-74.4231
atlantic|US|US-IA|41.4036|-95.0139
atoka|US|US-OK|34.3859|-96.1283
attawapiskat|CA|CA-ON|52.9277|-82.4167
attock|PK|PK-PB|33.7667|72.3598
attopeu|LA|LA-AT|14.8107|106.8318
atwood|US|US-KS|39.8067|-101.0421
atyrau|KZ|KZ-ATY|47.1048|51.8843
auburn|US|US-AL|32.6099|-85.4808
auburn|US|US-CA|38.8966|-121.0769
auburn|US|US-IN|41.367|-85.0589
auch|FR|FR-OCC|43.6456|0.5886
auckland|NZ|NZ-AUK|-36.8485|174.7635
audubon|US|US-IA|41.718|-94.9325
augsburg|DE|DE-BY|48.3715|10.8985
augusta|US|US-GA|33.471|-81.9748
augusta|US|US-KS|37.6867|-96.9767
augusta|US|US-ME|44.3106|-69.7795
aulander|US|US-NC|36.2296|-77.1141
aurangabad|IN|IN-MM|19.8776|75.3423
aurillac|FR|FR-ARA|44.9254|2.4398
aurora|US|US-CO|39.7294|-104.8319
aurora|US|US-NE|40.8672|-98.0042
aurora|US|US-OR|45.231|-122.7559
austin|US|US-MN|43.6666|-92.9746
austin|US|US-TX|30.2672|-97.7431
aus|NA|NA-KA|-26.6656|16.2611
auxerre|FR|FR-BFC|47.7996|3.5703
avalon|US|US-CA|33.3428|-118.3278
avarua|CK|CK-U-A|-21.2075|-159.7755
aviano|IT|IT-36|46.0706|12.5947
avignon|FR|FR-PAC|43.9483|4.8089
avord|FR|FR-CVL|47.0351|2.653
axum|ET|ET-TI|14.1211|38.7234
ayacucho|PE|PE-AYA|-13.1638|-74.2234
ayd n|TR|TR-09|37.845|27.8396
azamgarh|IN|IN-UP|26.0683|83.1836
azul|AR|AR-B|-36.778|-59.8585
bacau|RO|RO-BC|46.5672|26.9138
baco|ET|ET-SN|5.7833|36.5667
bad axe|US|US-MI|43.802|-83.0008
bad voslau|AT|AT-3|47.9653|16.2136
badajoz|ES|ES-EX|38.8779|-6.9706
bafata|GW|GW-BA|12.1658|-14.6617
bagani|NA|NA-KE|-18.1106|21.6165
bage|BR|BR-RS|-31.3314|-54.1069
baghdad|IQ|IQ-BG|33.3406|44.4009
bagram|AF|AF-PAR|34.9669|69.265
baguio|PH|PH-BAG|16.4164|120.5931
bahia blanca|AR|AR-B|-38.7176|-62.2654
bahir dar|ET|ET-AM|11.5936|37.3908
baie comeau|CA|CA-QC|49.2168|-68.1489
bainbridge|US|US-GA|30.9038|-84.5755
baker city|US|US-OR|44.7749|-117.8344
baker lake|CA|CA-NU|64.3201|-96.0212
bakersfield|US|US-CA|35.3733|-119.0187
baker|US|US-MT|46.367|-104.2847
baku|AZ|AZ-BA|40.3777|49.892
bal kesir|TR|TR-10|39.6492|27.8861
balchik|BG|BG-08|43.4217|28.1585
baler|PH|PH-AUR|15.7589|121.5607
balice|PL|PL-MA|50.088|19.7946
balikpapan|ID|ID-KI|-1.2675|116.8289
balkanabat|TM|TM-B|39.5108|54.3671
balkhash|KZ|KZ-KAR|46.8455|74.9821
ballina|AU|AU-NSW|-28.8641|153.5654
baltimore|US|US-MD|39.2904|-76.6122
balti|MD|MD-RS|47.7629|27.9285
bamako|ML|ML-2|12.6092|-7.9752
bamarni|IQ|IQ-DA|37.1216|43.2709
bambari|CF|CF-UK|5.768|20.6757
bamenda|CM|CM-NW|5.9597|10.146
bam|IR|IR-08|29.106|58.357
band rma|TR|TR-10|40.3522|27.9767
banda aceh|ID|ID-AC|5.5417|95.3333
bandar abbas|IR|IR-22|27.1865|56.2808
bandar e jask|IR|IR-22|25.6453|57.7755
bandar lampung|ID|ID-LA|-5.4292|105.2611
bandar seri begawan|BN|BN-BM|4.8904|114.9401
bandundu|CD|CD-KL|-3.3169|17.3806
bangalore|IN|IN-KA|12.9719|77.5937
bangassou|CF|CF-MB|4.7413|22.8184
bangkok|TH|TH-10|13.754|100.5014
bangor|US|US-ME|44.7988|-68.7726
bangui|CF|CF-MP|4.3612|18.555
banjarbaru|ID|ID-KS|-3.4406|114.8365
banjul|GM|GM-W|13.4527|-16.578
banyo|CM|CM-AD|6.75|11.8167
bar harbor|US|US-ME|44.3876|-68.2039
baraboo|US|US-WI|43.4711|-89.7443
baracoa|CU|CU-14|20.348|-74.4971
barahona|DO|DO-04|18.2086|-71.1007
barbacena|BR|BR-MG|-21.2258|-43.7736
barberey saint sulpice|FR|FR-GES|48.3386|4.0325
barcelona|ES|ES-CT|41.3888|2.159
barcelona|VE|VE-B|10.1384|-64.6877
barcelos|BR|BR-AM|-0.9736|-62.9269
bardstown|US|US-KY|37.8092|-85.4669
bareilly|IN|IN-UP|28.3668|79.4317
barinas|VE|VE-E|8.6206|-70.231
bari|IT|IT-75|41.1207|16.8698
barnaul|RU|RU-ALT|53.362|83.7279
barnwell|US|US-SC|33.2449|-81.3587
barquisimeto|VE|VE-K|10.0647|-69.357
barra do garcas|BR|BR-MT|-15.89|-52.2567
barrancabermeja|CO|CO-SAN|7.0653|-73.8547
barranquilla|CO|CO-ATL|10.9685|-74.7813
barrow in furness|GB|GB-ENG|54.1109|-3.2276
bartlesville|US|US-OK|36.7473|-95.9808
bartow|US|US-FL|27.8964|-81.8431
basco|PH|PH-BTN|20.4487|121.9702
basra|IQ|IQ-BA|30.5085|47.7804
basseterre|KN|KN-U-A|17.2955|-62.725
bastia|FR|FR-COR|42.7022|9.4512
bastrop|US|US-LA|32.7783|-91.9114
batam|ID|ID-KR|1.1494|104.0249
batavia|US|US-NY|42.9981|-78.1875
batavia|US|US-OH|39.077|-84.1769
bata|GQ|GQ-LI|1.8639|9.7658
batesville|US|US-AR|35.7698|-91.641
batesville|US|US-IN|39.3001|-85.2222
batesville|US|US-MS|34.3115|-89.9443
batman|TR|TR-72|37.8874|41.1322
batna|DZ|DZ-05|35.556|6.1741
baton rouge|US|US-LA|30.4433|-91.1875
batouri|CM|CM-ES|4.4333|14.3667
batsfjord|NO|NO-56|70.6343|29.7175
batticaloa|LK|LK-5|7.7102|81.6924
battle creek|US|US-MI|42.3173|-85.1782
battle mountain|US|US-NV|40.6421|-116.9343
batumi|GE|GE-AJ|41.6408|41.6306
baucau|TL|TL-BA|-8.4757|126.4563
baudette|US|US-MN|48.7125|-94.5999
bauru|BR|BR-SP|-22.3147|-49.0606
baxley|US|US-GA|31.7783|-82.3485
bay city|US|US-TX|28.9828|-95.9694
bay minette|US|US-AL|30.883|-87.773
bay st louis|US|US-MS|30.3088|-89.33
bayamo|CU|CU-12|20.3737|-76.6427
beach|US|US-ND|46.9181|-104.0044
beale air force base|US|US-CA|39.1092|-121.3544
beatrice|US|US-NE|40.2681|-96.747
beaufort|US|US-NC|34.7184|-76.6616
beaufort|US|US-SC|32.4317|-80.6699
beaumont|US|US-TX|30.0861|-94.1018
beauvais|FR|FR-HDF|49.4333|2.0833
beauvechain|BE|BE-WBR|50.782|4.7718
beaver falls|US|US-PA|40.752|-80.3192
beaver|US|US-UT|38.2769|-112.641
beaver|US|US-WV|37.7478|-81.1435
bechar|DZ|DZ-08|31.6167|-2.2167
bedford|US|US-MA|42.4907|-71.2762
bedford|US|US-PA|40.0187|-78.5039
beersheba|IL|IL-D|31.2518|34.7913
beeville|US|US-TX|28.401|-97.7497
beijing|CN|CN-11|39.9075|116.3972
beira|MZ|MZ-S|-19.8436|34.8389
beirut|LB|LB-JL|33.8933|35.5016
beitbridge|ZW|ZW-MS|-22.2167|30
bejaia|DZ|DZ-06|36.7559|5.0843
beja|PT|PT-02|38.0147|-7.8628
bekescsaba|HU|HU-BE|46.6833|21.1
beledweyne|SO|SO-HI|4.7358|45.2036
belem|BR|BR-PA|-1.4558|-48.5044
belen|US|US-NM|34.6628|-106.7764
belfast|GB|GB-NIR|54.5968|-5.9254
belgaum|IN|IN-KA|15.8521|74.5045
belgorod|RU|RU-BEL|50.6034|36.5809
belgrade|RS|RS-00|44.804|20.4651
belize city|BZ|BZ-BZ|17.4995|-88.1976
bella bella|CA|CA-BC|52.1631|-128.144
bella coola|CA|CA-BC|52.3718|-126.7539
bellaire|US|US-MI|44.9803|-85.2112
bellary|IN|IN-KA|15.1421|76.924
belle fourche|US|US-SD|44.6714|-103.8521
bellefontaine|US|US-OH|40.3612|-83.7597
belleville|US|US-IL|38.5201|-89.984
bellingham|US|US-WA|48.7596|-122.4882
belmont|US|US-MS|34.5098|-88.2092
belo horizonte|BR|BR-MG|-19.9208|-43.9378
bemidji|US|US-MN|47.4736|-94.8803
bend|US|US-OR|44.0582|-121.3153
bengaluru|IN|IN-KA|12.9719|77.5937
benguela|AO|AO-BGU|-12.5767|13.4027
benin|NG|NG-ED|6.3382|5.6258
bennettsville|US|US-SC|34.6174|-79.6848
bennington|US|US-VT|42.8781|-73.1968
benson|US|US-MN|45.315|-95.6025
benton harbor|US|US-MI|42.1167|-86.4542
bentonville|US|US-AR|36.3729|-94.2088
berberati|CF|CF-HS|4.2612|15.7922
berbera|SO|SO-WO|10.4396|45.0143
bergen|NO|NO-46|60.393|5.3242
bergerac|FR|FR-NAQ|44.8516|0.4817
berlevag|NO|NO-56|70.8578|29.0864
berlin|DE|DE-BR|52.5244|13.4105
berlin|US|US-NH|44.4687|-71.1851
bermejo|BO|BO-T|-22.7321|-64.3372
bern|CH|CH-BE|46.9481|7.4474
bertrix|BE|BE-WLX|49.856|5.2554
besalampy|MG|MG-M|-16.75|44.4833
beslan|RU|RU-SE|43.1928|44.5327
bessemer|US|US-AL|33.4018|-86.9544
betare oya|CM|CM-ES|5.6|14.0833
betera|ES|ES-VC|39.5911|-0.4615
bethel|US|US-AK|60.7922|-161.7558
bethlehem|ZA|ZA-FS|-28.2308|28.3071
betong|TH|TH-95|5.7743|101.0723
beziers|FR|FR-OCC|43.3412|3.214
bhavnagar|IN|IN-GJ|21.7629|72.1533
bhopal|IN|IN-MP|23.2547|77.4029
bhubaneswar|IN|IN-OR|20.2724|85.8339
bhuj|IN|IN-GJ|23.254|69.6693
bhuntar|IN|IN-HP|31.86|77.15
biak|ID|ID-PA|-1.1767|136.082
biarritz|FR|FR-NAQ|43.4806|-1.5568
bida|NG|NG-NI|9.0804|6.0099
big bear|US|US-CA|34.2611|-116.845
big piney|US|US-WY|42.5383|-110.1143
big rapids|US|US-MI|43.6981|-85.4837
big spring|US|US-TX|32.2504|-101.4787
big timber|US|US-MT|45.8349|-109.9555
bilaspur|IN|IN-CT|22.0801|82.1554
bilbao|ES|ES-PV|43.2627|-2.9253
billings|US|US-MT|45.7833|-108.5007
billund|DK|DK-83|55.7335|9.1078
bilma|NE|NE-1|18.6853|12.9164
biloxi|US|US-MS|30.396|-88.8853
bindlach|DE|DE-BY|49.9817|11.6139
binga|ZW|ZW-MN|-17.6203|27.3414
binghamton|US|US-NY|42.0987|-75.918
bingol|TR|TR-12|38.8847|40.4939
bintulu|MY|MY-13|3.1667|113.0333
bir moghrein|MR|MR-11|25.2213|-11.5793
birao|CF|CF-VK|10.2849|22.7882
biratnagar|NP|NP-P1|26.4551|87.2701
birjand|IR|IR-29|32.8663|59.2211
birmingham|GB|GB-ENG|52.4814|-1.8998
birmingham|US|US-AL|33.5207|-86.8025
biscarrosse|FR|FR-NAQ|44.3945|-1.1672
bisha|SA|SA-14|20.0005|42.6052
bishkek|KG|KG-C|42.87|74.59
bishop|US|US-CA|37.3635|-118.3951
bisho|ZA|ZA-EC|-32.8472|27.4422
biskra|DZ|DZ-07|34.8504|5.7281
bismarck|US|US-ND|46.8083|-100.7837
bissau|GW|GW-BS|11.8636|-15.5977
bitam|GA|GA-9|2.076|11.5007
black river falls|US|US-WI|44.2947|-90.8515
blackpool|GB|GB-ENG|53.8167|-3.05
blacksburg|US|US-VA|37.2296|-80.4139
blackstone|US|US-VA|37.0804|-77.9972
blackwell|US|US-OK|36.8045|-97.2828
blagoveschensk|RU|RU-AMU|50.2759|127.5264
blairsville|US|US-GA|34.8762|-83.9582
blair|US|US-NE|41.5444|-96.125
blakely|US|US-GA|31.3777|-84.9341
blanding|US|US-UT|37.6243|-109.4797
blantyre|MW|MW-BL|-15.785|35.0085
block island|US|US-RI|41.1723|-71.5578
bloemfontein|ZA|ZA-FS|-29.1211|26.214
bloomington|US|US-IN|39.1653|-86.5264
blountville|US|US-TN|36.5332|-82.3268
bluefields|NI|NI-AS|12.0129|-83.7645
bluefield|US|US-WV|37.2698|-81.2223
blytheville|US|US-AR|35.9273|-89.919
blythe|US|US-CA|33.6103|-114.5963
boa vista|BR|BR-RR|2.8197|-60.6733
bobo dioulasso|BF|BF-HOU|11.1806|-4.2949
boca raton|US|US-FL|26.3587|-80.0831
bocoyna|MX|MX-CHH|27.841|-107.5889
bodaybo|RU|RU-IRK|57.8535|114.2041
bodo|NO|NO-18|67.2827|14.3751
bodrum|TR|TR-48|37.0383|27.4292
boende|CD|CD-TU|-0.2816|20.8805
boerne|US|US-TX|29.7947|-98.732
bogalusa|US|US-LA|30.791|-89.8487
bogota|CO|CO-DC|4.6097|-74.0817
bogue|US|US-NC|34.6877|-77.1191
bohicon|BJ|BJ-ZO|7.1783|2.0667
boise|US|US-ID|43.6135|-116.2034
bojnord|IR|IR-28|37.4747|57.329
boke|GN|GN-B|10.9322|-14.2905
bokhtar|TJ|TJ-KT|37.8365|68.7776
bolivar|US|US-TN|35.2562|-88.9878
bologna|IT|IT-45|44.4938|11.3387
bolzano|IT|IT-32|46.4907|11.3398
bol|TD|TD-LC|13.4673|14.7135
bom jesus da lapa|BR|BR-BA|-13.255|-43.4181
bondoukou|CI|CI-ZZ|8.0402|-2.8
bonham|US|US-TX|33.5773|-96.1783
bonifay|US|US-FL|30.7919|-85.6796
bonners ferry|US|US-ID|48.6913|-116.3163
boone|US|US-IA|42.0597|-93.8802
boonville|US|US-MO|38.9736|-92.7432
boos|FR|FR-NOR|49.3885|1.2035
bordeaux|FR|FR-NAQ|44.8412|-0.5805
borger|US|US-TX|35.6678|-101.3974
borlange|SE|SE-W|60.4858|15.4371
boryspil|UA|UA-32|50.3505|30.9526
bosaso|SO|SO-BR|11.2842|49.1816
boscobel|US|US-WI|43.1344|-90.7054
bossangoa|CF|CF-AC|6.4926|17.4552
bossier city|US|US-LA|32.516|-93.7321
boston|US|US-MA|42.3584|-71.0598
bottineau|US|US-ND|48.8272|-100.4457
bouake|CI|CI-VB|7.6939|-5.0303
bouarfa|MA|MA-02|32.5338|-1.9621
bouar|CF|CF-NM|5.934|15.596
boudry|CH|CH-NE|46.9499|6.8376
bougouni|ML|ML-3|11.4177|-7.4832
boulay les barres|FR|FR-CVL|47.9839|1.7824
boulder city|US|US-NV|35.9786|-114.8325
boulder|US|US-CO|40.015|-105.2705
bourges|FR|FR-CVL|47.0833|2.4
bournemouth|GB|GB-ENG|50.7205|-1.8795
boutilimit|MR|MR-06|17.5458|-14.6978
bowie|US|US-TX|33.559|-97.8487
bowling green|US|US-KY|36.9903|-86.4436
bowman|US|US-ND|46.1831|-103.3949
bozeman|US|US-MT|45.6797|-111.0386
bradford|US|US-PA|41.9559|-78.6439
brady|US|US-TX|31.1352|-99.3351
braganca|PT|PT-04|41.8072|-6.759
brainerd|US|US-MN|46.358|-94.2008
brandon|CA|CA-MB|49.8469|-99.9531
brandon|GB|GB-ENG|52.3843|-1.3996
branson|US|US-MO|36.6437|-93.2185
brasilia|BR|BR-DF|-15.7797|-47.9297
brasov|RO|RO-BV|45.6486|25.6061
brasschaat|BE|BE-VAN|51.2912|4.4918
bratislava|SK|SK-BL|48.1482|17.1067
bratsk|RU|RU-IRK|56.1325|101.6142
braunschweig|DE|DE-NI|52.2659|10.5267
brazzaville|CG|CG-12|-4.2661|15.2832
breckenridge|US|US-TX|32.7557|-98.9023
bremen|DE|DE-HB|53.0758|8.8072
bremerton|US|US-WA|47.5673|-122.6326
brenham|US|US-TX|30.1669|-96.3977
breslau|CA|CA-ON|43.4668|-80.4164
brest|BY|BY-BR|52.1089|23.7175
brest|FR|FR-BRE|48.3903|-4.4863
bria|CF|CF-HK|6.5423|21.9863
bridgeport|US|US-CT|41.1792|-73.1894
bridgeport|US|US-TX|33.2101|-97.7548
bridgeport|US|US-WV|39.2865|-80.2562
bridgetown|BB|BB-01|13.1073|-59.6202
bridgewater|US|US-VA|38.3821|-78.9767
brigham city|US|US-UT|41.5102|-112.0155
brighton|GB|GB-ENG|50.8284|-0.1395
brindisi|IT|IT-75|40.6322|17.9361
brisbane|AU|AU-QLD|-27.4679|153.0281
bristol|GB|GB-ENG|51.4552|-2.5966
britton|US|US-SD|45.7916|-97.7509
brive|FR|FR-NAQ|45.1589|1.5333
brno|CZ|CZ-JM|49.1952|16.608
broadwood|AU|AU-WA|-30.7903|121.4549
broken bow|US|US-NE|41.402|-99.6393
broken hill|AU|AU-NSW|-31.9652|141.4512
bronnoy|NO|NO-18|65.4749|12.2129
brookhaven|US|US-MS|31.5791|-90.4406
brookings|US|US-OR|42.0526|-124.284
brookings|US|US-SD|44.3114|-96.7984
brooksville|US|US-FL|28.5555|-82.3899
broome|AU|AU-WA|-17.9554|122.2392
broughton|GB|GB-WLS|53.163|-2.9931
brownsville|US|US-TX|25.9018|-97.4975
brownwood|US|US-TX|31.7093|-98.9912
brunswick|US|US-GA|31.1501|-81.4915
brunswick|US|US-ME|43.9145|-69.9653
bryansk|RU|RU-BRY|53.271|34.3214
bryant|US|US-AR|34.5959|-92.4891
bryan|US|US-TX|30.6744|-96.37
bucaramanga|CO|CO-SAN|7.125|-73.1189
bucharest|RO|RO-B|44.4323|26.1063
buckeburg|DE|DE-NI|52.2607|9.0494
buckeye|US|US-AZ|33.3703|-112.5838
buckhannon|US|US-WV|38.994|-80.232
budapest|HU|HU-BU|47.4984|19.0405
buena vista|US|US-CO|38.8422|-106.1311
buenaventura|CO|CO-VAC|3.8796|-77.031
buenos aires|AR|AR-B|-34.6131|-58.3772
buenos aires|AR|AR-C|-34.6131|-58.3772
buffalo narrows|CA|CA-SK|55.8609|-108.479
buffalo|US|US-MN|45.1719|-93.8747
buffalo|US|US-NY|42.8865|-78.8784
buffalo|US|US-WY|44.3483|-106.6989
buigny saint maclou|FR|FR-HDF|50.1553|1.8135
bujumbura|BI|BI-BM|-3.3819|29.3614
bukhara|UZ|UZ-BU|39.7703|64.4307
bukoba|TZ|TZ-05|-1.3317|31.8122
bulawayo|ZW|ZW-BU|-20.15|28.5833
bullhead city|US|US-AZ|35.1478|-114.5683
bullsbrook|AU|AU-WA|-31.669|115.9999
bundaberg|AU|AU-QLD|-24.8662|152.3479
buochs|CH|CH-NW|46.974|8.4228
buraimi|OM|OM-BU|24.2509|55.7931
burao|SO|SO-TO|9.5221|45.5336
buras|US|US-LA|29.3519|-89.5242
burbach|DE|DE-NW|50.7511|8.0794
burbank|US|US-CA|34.1808|-118.309
buren|DE|DE-NW|51.5511|8.5596
buren|NL|NL-FR|53.4472|5.7991
burgas|BG|BG-02|42.5065|27.4689
burgos|ES|ES-CL|42.3411|-3.7018
buriram|TH|TH-31|14.9943|103.1039
burley|US|US-ID|42.5357|-113.7928
burlington|US|US-CO|39.3061|-102.2694
burlington|US|US-IA|40.8075|-91.1129
burlington|US|US-KS|38.1945|-95.7428
burlington|US|US-NC|36.0957|-79.4378
burlington|US|US-VT|44.4759|-73.2121
burlington|US|US-WA|48.4757|-122.3254
burlington|US|US-WI|42.6781|-88.2762
burnet|US|US-TX|30.7582|-98.2284
burns|US|US-OR|43.5863|-119.0541
bursa|TR|TR-16|40.1956|29.0601
bury saint edmunds|GB|GB-ENG|52.2463|0.7111
busan|KR|KR-26|35.1017|129.03
bushehr|IR|IR-18|28.9689|50.8366
busselton|AU|AU-WA|-33.6525|115.3455
butembo|CD|CD-NK|0.1416|29.2912
butgenbach|BE|BE-WLG|50.4269|6.205
butler|US|US-GA|32.5571|-84.2382
butler|US|US-PA|40.8612|-79.8953
butterworth|MY|MY-07|5.3991|100.3638
butte|US|US-MT|46.0038|-112.5347
bydgoszcz|PL|PL-KP|53.1235|18.0076
byron|US|US-CA|37.8672|-121.638
cabatuan|PH|PH-ILI|10.8794|122.486
cabinda|AO|AO-CAB|-5.562|12.1948
cabo frio|BR|BR-RJ|-22.8872|-42.0262
cabo san lucas|MX|MX-BCS|22.8909|-109.9124
cadillac|US|US-MI|44.252|-85.4012
caen|FR|FR-NOR|49.1859|-0.3591
caernarfon|GB|GB-WLS|53.1413|-4.2702
cagayan de oro|PH|PH-CGY|8.4822|124.6472
cagliari|IT|IT-88|39.2305|9.1192
cahul|MD|MD-CH|45.9046|28.1952
cairns|AU|AU-QLD|-16.9237|145.7661
cairo|EG|EG-C|30.0626|31.2497
cairo|US|US-IL|37.0053|-89.1765
cajamarca|PE|PE-CAJ|-7.1638|-78.5003
calabar|NG|NG-CR|4.9589|8.327
calais|FR|FR-HDF|50.9519|1.8564
calama|CL|CL-AN|-22.4567|-68.9237
calapan|PH|PH-MDR|13.4117|121.1803
calden|DE|DE-HE|51.4094|9.4019
caldwell|US|US-ID|43.6629|-116.6874
caldwell|US|US-NJ|40.8398|-74.2765
caldwell|US|US-TX|30.5313|-96.693
calexico|US|US-CA|32.679|-115.4989
calgary|CA|CA-AB|51.0501|-114.0853
calhoun|US|US-GA|34.5026|-84.951
calicut|IN|IN-KL|11.248|75.7804
california|US|US-MD|38.3004|-76.5074
cali|CO|CO-VAC|3.4305|-76.5199
calvinia|ZA|ZA-NC|-31.4707|19.776
calvi|FR|FR-COR|42.566|8.7571
camaguey|CU|CU-09|21.3808|-77.9169
camarillo|US|US-CA|34.2164|-119.0376
cambridge bay|CA|CA-NU|69.1149|-105.0548
cambridge|GB|GB-ENG|52.2|0.1167
cambridge|US|US-MD|38.5632|-76.0788
cambridge|US|US-MN|45.5727|-93.2244
cambridge|US|US-NE|40.282|-100.1657
cambridge|US|US-OH|40.0312|-81.5885
camdenton|US|US-MO|38.0081|-92.7446
camden|US|US-AR|33.5846|-92.8343
camden|US|US-SC|34.2465|-80.607
cameri|IT|IT-21|45.5016|8.6625
cameron|US|US-TX|30.8533|-96.9769
camilla|US|US-GA|31.2313|-84.2105
camiri|BO|BO-S|-20.0406|-63.524
camp douglas|US|US-WI|43.9225|-90.2715
camp springs|US|US-MD|38.804|-76.9066
campbell bay|IN|IN-AN|7.0083|93.8942
campbell river|CA|CA-BC|50.0163|-125.2446
campbellsville|US|US-KY|37.3434|-85.3419
campbeltown|GB|GB-SCT|55.4258|-5.6076
campeche|MX|MX-CAM|19.8407|-90.5168
campia turzii|RO|RO-CJ|46.55|23.8833
campina grande|BR|BR-PB|-7.2306|-35.8811
campinas|BR|BR-SP|-22.9056|-47.0608
campo grande|BR|BR-MS|-20.4428|-54.6464
campo nellelba|IT|IT-52|42.748|10.2333
campoformido|IT|IT-36|46.0195|13.1575
campos dos goytacazes|BR|BR-RJ|-21.7523|-41.3304
can tho|VN|VN-SW|10.0371|105.7883
canadian|US|US-TX|35.9128|-100.3821
canakkale|TR|TR-17|40.1555|26.4127
canberra|AU|AU-ACT|-35.2835|149.1281
canby|US|US-MN|44.7089|-96.2764
cancun|MX|MX-ROO|21.1743|-86.8466
cando|US|US-ND|48.4867|-99.2099
cannes|FR|FR-PAC|43.5514|7.0128
canon|US|US-GA|34.3462|-83.1099
canton|US|US-GA|34.2368|-84.4908
cap haitien|HT|HT-ND|19.7594|-72.1981
cap skirring|SN|SN-ZG|12.3501|-16.7171
cape girardeau|US|US-MO|37.3059|-89.5181
cape town|ZA|ZA-WC|-33.9258|18.4232
caracas|VE|VE-M|10.488|-66.8792
caransebes|RO|RO-CS|45.4167|22.2167
carcassonne|FR|FR-OCC|43.2165|2.3486
cardiff|GB|GB-WLS|51.48|-3.18
carepa|CO|CO-ANT|7.7585|-76.6525
caribou|US|US-ME|46.8606|-68.012
carlisle|GB|GB-ENG|54.8951|-2.9382
carlisle|US|US-AR|34.7832|-91.7465
carlsbad|US|US-CA|33.1581|-117.3506
carlsbad|US|US-NM|32.4207|-104.2288
carmelo|UY|UY-CO|-34.0002|-58.284
carmi|US|US-IL|38.0909|-88.1586
carnarvon|AU|AU-WA|-24.8826|113.6571
carolina|BR|BR-MA|-7.3356|-47.4622
carolina|ZA|ZA-MP|-26.0693|30.1149
caro|US|US-MI|43.4907|-83.3988
carrington|US|US-ND|47.4497|-99.1262
carrizal|VE|VE-J|10.3499|-66.9863
carrizo springs|US|US-TX|28.5219|-99.8606
carrollton|US|US-GA|33.5801|-85.0766
carroll|US|US-IA|42.0658|-94.8669
carson city|US|US-NV|39.1638|-119.7674
cartagena|CO|CO-BOL|10.3982|-75.4933
cartersville|US|US-GA|34.1653|-84.8023
carterton|GB|GB-ENG|51.7591|-1.5943
carthage|US|US-NC|35.346|-79.417
carthage|US|US-TX|32.1574|-94.3374
carupano|VE|VE-R|10.6652|-63.2539
casa grande|US|US-AZ|32.8795|-111.7573
casablanca|MA|MA-06|33.5883|-7.6114
cascade locks|US|US-OR|45.6698|-121.8906
cascais|PT|PT-11|38.6968|-9.4215
cascavel|BR|BR-PR|-24.9558|-53.4553
caselle torinese|IT|IT-21|45.1746|7.6429
caselle|IT|IT-34|45.4134|10.8957
caserta|IT|IT-72|41.0726|14.3323
casper|US|US-WY|42.8666|-106.3131
cassagnes begonhes|FR|FR-OCC|44.1689|2.5301
castellon de la plana|ES|ES-VC|39.9857|-0.0493
castlegar|CA|CA-BC|49.3232|-117.6583
castletown|IM|IM-U-A|54.0745|-4.6536
castres|FR|FR-OCC|43.6053|2.2409
castries|LC|LC-02|13.9957|-61.0061
castroville|US|US-TX|29.3558|-98.8786
catacamas|HN|HN-OL|14.8511|-85.8941
catamarca|AR|AR-K|-28.4696|-65.7852
catania|IT|IT-82|37.4922|15.0704
catarman|PH|PH-NSA|12.4989|124.6377
catumbela|AO|AO-BGU|-12.43|13.5468
cavalier|US|US-ND|48.7939|-97.6223
caxias do sul|BR|BR-RS|-29.1681|-51.1794
cedar bluff|US|US-VA|37.0876|-81.759
cedar city|US|US-UT|37.6775|-113.0619
cedar rapids|US|US-IA|42.0083|-91.6441
cedarville|US|US-CA|41.5291|-120.1733
ceiba|PR|PR-U-A|18.2641|-65.6485
celle|DE|DE-NI|52.6226|10.0805
centerville|US|US-IA|40.7342|-92.8741
center|US|US-TX|31.7955|-94.1791
centralia|US|US-IL|38.5251|-89.1334
ceres|AR|AR-S|-29.8811|-61.9452
cervia|IT|IT-45|44.262|12.3481
ceuta|ES|ES-CE|35.8892|-5.3204
chabeuil|FR|FR-ARA|44.8984|5.0144
chachagui|CO|CO-NAR|1.3594|-77.2837
chachapoyas|PE|PE-AMA|-6.2317|-77.869
chadron|US|US-NE|42.8294|-102.9999
chaiten|CL|CL-LL|-42.916|-72.7063
chake chake|TZ|TZ-25|-5.2459|39.7666
challis|US|US-ID|44.5046|-114.2317
chaloem phra kiat|TH|TH-30|15.0051|102.2703
chalon sur saone|FR|FR-BFC|46.7811|4.8537
chalons en champagne|FR|FR-GES|48.9539|4.3672
chamberlain|US|US-SD|43.8108|-99.3307
chambery|FR|FR-ARA|45.5663|5.9208
champerico|GT|GT-RE|14.2921|-91.9134
chanaral|CL|CL-AT|-26.343|-70.6165
chandigarh|IN|IN-CH|30.7363|76.7884
chandler|US|US-AZ|33.3062|-111.8412
chandler|US|US-OK|35.7017|-96.8809
changchun|CN|CN-22|43.88|125.3228
changsha|CN|CN-43|28.1987|112.9709
changuinola|PA|PA-1|9.43|-82.52
chanute|US|US-KS|37.6792|-95.4572
chapeco|BR|BR-SC|-27.0964|-52.6183
chapleau|CA|CA-ON|47.8405|-83.4034
charallave|VE|VE-M|10.2425|-66.8572
chariton|US|US-IA|41.0139|-93.3066
charleroi|BE|BE-WHT|50.4114|4.4445
charles city|US|US-IA|43.0664|-92.6724
charleston|US|US-SC|32.7763|-79.9327
charleston|US|US-WV|38.3498|-81.6326
charlestown|IE|IE-MO|53.9642|-8.7942
charlestown|KN|KN-U-A|17.1333|-62.6167
charleville mezieres|FR|FR-GES|49.7685|4.7249
charleville|AU|AU-QLD|-26.4054|146.2427
charlevoix|US|US-MI|45.3181|-85.2584
charlotte amalie|VI|VI-ST|18.3419|-64.9307
charlottesville|US|US-VA|38.0293|-78.4767
charlottetown|CA|CA-PE|46.2346|-63.1256
charlotte|US|US-MI|42.5637|-84.8358
charlotte|US|US-NC|35.2271|-80.8431
charmeil|FR|FR-ARA|46.1613|3.393
charnay les macon|FR|FR-BFC|46.3075|4.7848
chartres|FR|FR-CVL|48.4469|1.4893
chase city|US|US-VA|36.7993|-78.4583
chaspuzac|FR|FR-ARA|45.0682|3.7491
chassieu|FR|FR-ARA|45.7458|4.9709
chateaudun|FR|FR-CVL|48.0709|1.3378
chateauroux|FR|FR-CVL|46.8125|1.6936
chatham|US|US-MA|41.6821|-69.9597
chatillon sur seine|FR|FR-BFC|47.8585|4.5738
chattanooga|US|US-TN|35.0456|-85.3097
chattogram|BD|BD-B|22.3384|91.8317
cheboksary|RU|RU-CU|56.1322|47.246
cheboygan|US|US-MI|45.647|-84.4745
chehalis|US|US-WA|46.6621|-122.964
chelyabinsk|RU|RU-CHE|55.1611|61.4288
chengdu|CN|CN-51|30.6667|104.0667
chennai|IN|IN-TN|13.0878|80.2785
cheongju|KR|KR-43|36.6372|127.4897
cheraw|US|US-SC|34.6977|-79.8834
cherbourg|FR|FR-NOR|49.6398|-1.6164
cherdakly|RU|RU-ULY|54.355|48.8454
cherepovets|RU|RU-VLG|59.1333|37.9
cherkasy|UA|UA-71|49.4445|32.0574
chernivtsi|UA|UA-77|48.2905|25.9324
cherokee|US|US-IA|42.7494|-95.5517
chesapeake|US|US-VA|36.819|-76.2749
chester|US|US-CA|40.3063|-121.2319
chester|US|US-CT|42.2793|-72.9787
chester|US|US-SC|34.7049|-81.2143
chetek|US|US-WI|45.3141|-91.651
chetumal|MX|MX-ROO|18.5196|-88.304
chetwynd|CA|CA-BC|55.6999|-121.6363
chevak|US|US-AK|61.5278|-165.5864
cheyenne|US|US-WY|41.14|-104.8202
chiang mai|TH|TH-50|18.7904|98.9847
chiang rai|TH|TH-57|19.9086|99.8325
chibougamau|CA|CA-QC|49.9168|-74.3659
chicago|US|US-IL|41.85|-87.65
chickasha|US|US-OK|35.0526|-97.9364
chiclayo|PE|PE-LAM|-6.7701|-79.8549
chicopee|US|US-MA|42.1487|-72.6079
chico|US|US-CA|39.7285|-121.8375
chievres|BE|BE-WHT|50.5879|3.8071
chihuahua|MX|MX-CHH|28.6353|-106.0889
childress|US|US-TX|34.4265|-100.204
chile chico|CL|CL-AI|-46.541|-71.7237
chilecito|AR|AR-F|-29.1616|-67.4993
chillan|CL|CL-NB|-36.6066|-72.1034
chillicothe|US|US-MO|39.7953|-93.5524
chillicothe|US|US-OH|39.3331|-82.9824
chimbote|PE|PE-ANC|-9.0751|-78.5937
chimoio|MZ|MZ-B|-19.1164|33.4833
chinandega|NI|NI-CI|12.6295|-87.1313
chinook|US|US-MT|48.59|-109.2313
chino|US|US-CA|34.0122|-117.6889
chipata|ZM|ZM-03|-13.6333|32.65
chipinge|ZW|ZW-MA|-20.1883|32.6237
chiredzi|ZW|ZW-MV|-21.05|31.6667
chisinau|MD|MD-CU|47.009|28.8594
chitato|AO|AO-LNO|-7.3447|20.8201
chita|RU|RU-ZAB|52.0431|113.4917
chitipa|MW|MW-CT|-9.7024|33.2697
chitose|JP|JP-01|42.8194|141.6522
chitrakoot|IN|IN-UP|25.2147|80.9165
chlef|DZ|DZ-02|36.1653|1.3345
chofu|JP|JP-13|35.6592|139.5484
chongqing|CN|CN-50|29.5603|106.5577
choteau|US|US-MT|47.8125|-112.1836
chotusice|CZ|CZ-ST|49.9491|15.3943
christchurch|NZ|NZ-CAN|-43.5333|172.6333
christiansted|VI|VI-SC|17.7468|-64.7056
chumphon|TH|TH-86|10.4957|99.1797
churchill falls|CA|CA-NL|53.5315|-64.0085
churchill|CA|CA-MB|58.7681|-94.1667
churchville|US|US-MD|40.0654|-74.9191
cienfuegos|CU|CU-06|22.1468|-80.4481
cigli|TR|TR-35|38.4965|27.0703
cincinnati|US|US-OH|39.1271|-84.5144
circleville|US|US-OH|39.6006|-82.946
circle|US|US-MT|47.4167|-105.5922
ciro redondo|CU|CU-08|22.0192|-78.7036
cisco|US|US-TX|32.3882|-98.9792
ciudad bolivar|VE|VE-F|8.1237|-63.5469
ciudad del carmen|MX|MX-CAM|18.6459|-91.8299
ciudad del este|PY|PY-10|-25.5036|-54.6507
ciudad juarez|MX|MX-CHH|31.7202|-106.4608
ciudad madero|MX|MX-TAM|22.2475|-97.8367
ciudad obregon|MX|MX-SON|27.4864|-109.9408
ciudad real|ES|ES-CM|38.9863|-3.9291
ciudad victoria|MX|MX-TAM|23.7406|-99.1436
claremore|US|US-OK|36.3126|-95.6161
clarinda|US|US-IA|40.7398|-95.038
clarion|US|US-IA|42.7316|-93.733
clarksdale|US|US-MS|34.2001|-90.5709
clarksville|US|US-TN|36.5298|-87.3594
clarksville|US|US-TX|33.6107|-95.0527
clarksville|US|US-VA|36.624|-78.5569
claxton|US|US-GA|32.1616|-81.904
clayton|US|US-NM|36.4517|-103.1841
clearfield|US|US-PA|41.0273|-78.4392
clearwater|US|US-FL|27.9659|-82.8001
cleburne|US|US-TX|32.3476|-97.3867
clemson|US|US-SC|34.6834|-82.8374
clermont ferrand|FR|FR-ARA|45.7797|3.0868
cleveland|US|US-MS|33.744|-90.7248
cleveland|US|US-OH|41.4995|-81.6954
cleveland|US|US-TN|35.1595|-84.8766
cleveland|US|US-TX|30.3413|-95.0855
clewiston|US|US-FL|26.7542|-80.9337
clintonville|US|US-WI|44.6205|-88.7623
clinton|CA|CA-BC|51.0831|-121.586
clinton|US|US-AR|35.5915|-92.4604
clinton|US|US-IA|41.8445|-90.1887
clinton|US|US-MO|38.3686|-93.7783
clinton|US|US-NC|34.998|-78.3233
clinton|US|US-OK|35.5156|-98.9673
cloncurry|AU|AU-QLD|-20.7072|140.513
cloquet|US|US-MN|46.7216|-92.4594
clovis|US|US-NM|34.4048|-103.2052
cluj napoca|RO|RO-CJ|46.7667|23.6
clyde river|CA|CA-NU|70.4723|-68.5899
coatesville|US|US-PA|39.9832|-75.8238
coban|GT|GT-AV|15.4703|-90.3745
cobbitty|AU|AU-NSW|-34.0159|150.6785
cobija|BO|BO-N|-11.0267|-68.7692
coca|EC|EC-D|-0.4497|-76.9972
cochabamba|BO|BO-C|-17.3819|-66.1599
cochrane|CL|CL-AI|-47.2557|-72.5695
cochran|US|US-GA|32.3868|-83.3546
cockburn town|TC|TC-GT|21.4612|-71.1419
cocoa beach|US|US-FL|28.3206|-80.6092
codroipo|IT|IT-36|45.9647|12.9799
cody|US|US-WY|44.5263|-109.0565
coeur dalene|US|US-ID|47.6777|-116.7805
coffeyville|US|US-KS|37.0373|-95.6164
coffs harbour|AU|AU-NSW|-30.2963|153.1135
coimbatore|IN|IN-TN|11.0056|76.9661
colby|US|US-KS|39.3958|-101.0524
cold lake|CA|CA-AB|54.4653|-110.1815
coldwater|US|US-KS|37.2689|-99.3268
coldwater|US|US-MI|41.9403|-85.0005
coleman|US|US-TX|31.8274|-99.4264
colima|MX|MX-COL|19.2447|-103.7127
college park|US|US-MD|38.9807|-76.9369
college station|US|US-TX|30.628|-96.3344
colmar|FR|FR-GES|48.0808|7.3558
colmenar viejo|ES|ES-MD|40.6591|-3.7676
colombo|LK|LK-1|6.9355|79.8487
colonia del sacramento|UY|UY-CO|-34.4626|-57.8398
colon|PA|PA-3|9.3603|-79.9002
colorado city|US|US-AZ|36.9903|-112.9758
colorado springs|US|US-CO|38.8339|-104.8214
colstrip|US|US-MT|45.8842|-106.6236
columbia|US|US-MO|38.9517|-92.3341
columbia|US|US-MS|31.2518|-89.8376
columbia|US|US-SC|34.0007|-81.0348
columbus|US|US-GA|32.461|-84.9877
columbus|US|US-IN|39.2014|-85.9214
columbus|US|US-MS|33.4957|-88.4273
columbus|US|US-NE|41.4297|-97.3684
columbus|US|US-OH|39.9612|-82.9988
columbus|US|US-TX|29.7066|-96.5397
comanche|US|US-TX|31.8974|-98.6037
comiso|IT|IT-82|36.9489|14.6073
comodoro rivadavia|AR|AR-U|-45.8626|-67.494
comox|CA|CA-BC|49.6829|-124.9361
conakry|GN|GN-C|9.538|-13.6773
conceicao do araguaia|BR|BR-PA|-8.2644|-49.2698
concepcion|BO|BO-S|-16.4333|-60.9
concepcion|CL|CL-BI|-36.827|-73.0498
concepcion|PY|PY-1|-23.3998|-57.4324
concordia|AR|AR-E|-31.3919|-58.0171
concordia|US|US-KS|39.5708|-97.6625
concord|US|US-CA|37.978|-122.0311
concord|US|US-NC|35.4089|-80.5816
concord|US|US-NH|43.2081|-71.5376
connellsville|US|US-PA|40.0179|-79.5895
connersville|US|US-IN|39.6412|-85.1411
constanta|RO|RO-CT|44.1807|28.6343
constantine|DZ|DZ-25|36.365|6.6147
conway|US|US-AR|35.0887|-92.4421
conway|US|US-SC|33.836|-79.0478
coober pedy|AU|AU-SA|-29.0141|134.755
cooch behar|IN|IN-WB|26.3254|89.4451
cook|US|US-MN|47.8524|-92.6896
coolidge|US|US-AZ|32.9778|-111.5176
cooma|AU|AU-NSW|-36.2352|149.1241
cooperstown|US|US-ND|47.4444|-98.124
copan ruinas|HN|HN-CP|14.8394|-89.1558
copenhagen|DK|DK-84|55.6759|12.5655
copiapo|CL|CL-AT|-27.3674|-70.3322
coral harbour|CA|CA-NU|64.1383|-83.1654
cordele|US|US-GA|31.9635|-83.7824
cordoba|AR|AR-X|-31.4065|-64.1885
cordoba|ES|ES-AN|37.8916|-4.7727
cordova|US|US-AK|60.5432|-145.7587
corinth|US|US-MS|34.9343|-88.5223
cork|IE|IE-CO|51.898|-8.4706
corlu|TR|TR-59|41.1607|27.8009
cormeilles en vexin|FR|FR-IDF|49.116|2.0194
cornelia|US|US-GA|34.5115|-83.5271
corona|US|US-CA|33.8753|-117.5664
coronel oviedo|PY|PY-5|-25.4461|-56.4393
coro|VE|VE-I|11.4077|-69.6782
corpus christi|US|US-TX|27.8006|-97.3964
corrientes|AR|AR-W|-27.4678|-58.8344
corsicana|US|US-TX|32.0954|-96.4689
cortez|US|US-CO|37.3489|-108.5859
cortland|US|US-NY|42.6012|-76.1805
corumba|BR|BR-MS|-19.0092|-57.6533
corvallis|US|US-OR|44.5646|-123.262
corvera|ES|ES-MC|37.831|-1.1573
cosoleacaque|MX|MX-VER|17.9991|-94.6359
cotonou|BJ|BJ-AQ|6.3654|2.4183
cottonwood|US|US-AZ|34.7392|-112.0099
cotulla|US|US-TX|28.4369|-99.235
council bluffs|US|US-IA|41.2619|-95.8608
courcelles les montbeliard|FR|FR-BFC|47.5011|6.7846
covington|US|US-GA|33.5968|-83.8602
covington|US|US-TN|35.5643|-89.6465
cowley|US|US-WY|44.8833|-108.4696
coxen hole|HN|HN-IB|16.3155|-86.5397
coxs bazar|BD|BD-B|21.4397|92.0096
coyhaique|CL|CL-AI|-45.5752|-72.0662
cozumel|MX|MX-ROO|20.5004|-86.9427
craig|US|US-CO|40.5153|-107.5464
craiova|RO|RO-DJ|44.3167|23.8
cranbrook|CA|CA-BC|49.4999|-115.7688
cranfield|GB|GB-ENG|52.0687|-0.6088
crawfordsville|US|US-IN|40.0412|-86.8744
creede|US|US-CO|37.8492|-106.9264
creil|FR|FR-HDF|49.2567|2.4848
crescent city|US|US-CA|41.756|-124.2017
creston|US|US-IA|41.0586|-94.3613
crestview|US|US-FL|30.7621|-86.5705
creswell|US|US-OR|43.9179|-123.0245
crewe|US|US-VA|37.1732|-78.1233
crockett|US|US-TX|31.3182|-95.4566
crookston|US|US-MN|47.7741|-96.6081
crosby|US|US-ND|48.9142|-103.2949
cross city|US|US-FL|29.6347|-83.1269
crossville|US|US-TN|35.949|-85.0269
cruzeiro do sul|BR|BR-AC|-7.6276|-72.6776
crystal river|US|US-FL|28.9025|-82.5926
cuamba|MZ|MZ-A|-14.8031|36.5372
cucuta|CO|CO-NSA|7.9075|-72.5049
cuenca|EC|EC-A|-2.8953|-78.9963
cuiaba|BR|BR-MT|-15.5961|-56.0967
culbertson|US|US-MT|48.1445|-104.5169
culiacan|MX|MX-SIN|24.8021|-107.3942
culleredo|ES|ES-GA|43.2879|-8.3886
cullman|US|US-AL|34.1748|-86.8436
culpeper|US|US-VA|38.4732|-77.9967
cumana|VE|VE-R|10.4639|-64.1786
cumberland|US|US-WI|45.5322|-92.0193
curico|CL|CL-ML|-34.9828|-71.2394
curitiba|BR|BR-PR|-25.4278|-49.2731
curuzu cuatia|AR|AR-W|-29.7914|-58.0499
cusco|PE|PE-CUS|-13.5319|-71.967
cushing|US|US-OK|35.9851|-96.767
custer|US|US-SD|43.7667|-103.5988
cut bank|US|US-MT|48.633|-112.3262
da lat|VN|VN-CH|11.9465|108.4419
da nang|VN|VN-SCC|16.0678|108.2208
daegu|KR|KR-27|35.871|128.6012
daet|PH|PH-CAN|14.1122|122.9553
dakar|SN|SN-DK|14.6937|-17.4441
dakhla|EH|EH-U-A|23.6848|-15.958
dalaman|TR|TR-48|36.7659|28.8028
dalcahue|CL|CL-LL|-42.3784|-73.6501
dalhart|US|US-TX|36.0595|-102.5132
dalian|CN|CN-21|38.9122|121.6022
dallas|US|US-GA|33.9237|-84.8408
dallas|US|US-TX|32.7831|-96.8067
dalton|US|US-GA|34.7698|-84.9702
daman|IN|IN-DH|20.4143|72.8324
damascus|SY|SY-DI|33.5102|36.2913
danbury|US|US-CT|41.3948|-73.454
dansville|US|US-NY|42.5609|-77.6961
danville|US|US-IL|40.1245|-87.63
danville|US|US-KY|37.6456|-84.7722
danville|US|US-VA|36.586|-79.395
dapaong|TG|TG-S|10.8623|0.2076
daporijo|IN|IN-AR|27.9911|94.2296
dar es salaam|TZ|TZ-02|-6.8235|39.2695
darlington|GB|GB-ENG|54.5243|-1.5504
darlington|US|US-SC|34.2999|-79.8762
darwin|AU|AU-NT|-12.4611|130.8419
dasoguz|TM|TM-D|41.8363|59.9666
dauphin|CA|CA-MB|51.1494|-100.0502
davao|PH|PH-DVO|7.0731|125.6128
davenport|US|US-IA|41.5236|-90.5776
david|PA|PA-4|8.4273|-82.4309
davis|US|US-CA|38.5449|-121.7405
dawson city|CA|CA-YT|64.0601|-139.4333
dawson creek|CA|CA-BC|55.7598|-120.2403
dawson|US|US-GA|31.7738|-84.448
daytona beach|US|US-FL|29.2108|-81.0228
dayton|US|US-OH|39.759|-84.1916
dayton|US|US-TN|35.494|-85.0124
de aar|ZA|ZA-NC|-30.6497|24.0123
de quincy|US|US-LA|30.4505|-93.4332
de smet|US|US-SD|44.3875|-97.5503
deauville|FR|FR-NOR|49.357|0.07
debre markos|ET|ET-AM|10.35|37.7333
debre zeyit|ET|ET-OR|8.7523|38.9785
debrecen|HU|HU-HB|47.5317|21.6244
decatur|US|US-AL|34.6059|-86.9833
decatur|US|US-IL|39.8403|-88.9548
decatur|US|US-TX|33.2343|-97.5861
decimomannu|IT|IT-88|39.3103|8.9696
decorah|US|US-IA|43.3033|-91.7857
dedougou|BF|BF-MOU|12.4636|-3.4607
deer lake|CA|CA-NL|49.1667|-57.4316
deer lodge|US|US-MT|46.3958|-112.73
deer park|US|US-WA|47.9543|-117.4769
defiance|US|US-OH|41.2845|-84.3558
defuniak springs|US|US-FL|30.721|-86.1152
dehradun|IN|IN-UT|30.3244|78.0339
deir ez zor|SY|SY-DY|35.3359|40.1408
dekalb|US|US-IL|41.9295|-88.7504
del norte|US|US-CO|37.6789|-106.3534
del rio|US|US-TX|29.3627|-100.8968
deland|US|US-FL|29.0283|-81.3031
delano|US|US-CA|35.7688|-119.247
delaware|US|US-OH|40.2987|-83.068
deline|CA|CA-NT|65.1984|-123.4056
delta|US|US-CO|38.7422|-108.069
delta|US|US-UT|39.3522|-112.5772
deming|US|US-NM|32.2687|-107.7586
demopolis|US|US-AL|32.5176|-87.8364
den helder|NL|NL-NH|52.9599|4.7593
denison|US|US-IA|42.0178|-95.3553
denison|US|US-TX|33.7557|-96.5367
denizli|TR|TR-20|37.7742|29.0875
denton|US|US-TX|33.2148|-97.1331
denver city|US|US-TX|32.9646|-102.8291
denver|US|US-CO|39.7392|-104.9847
deoghar|IN|IN-JH|24.4898|86.699
dequeen|US|US-AR|34.0379|-94.3413
derby|AU|AU-WA|-17.3029|123.6286
deridder|US|US-LA|30.8463|-93.289
derry|GB|GB-NIR|54.9981|-7.3093
des moines|US|US-IA|41.6005|-93.6091
dessie|ET|ET-AM|11.1333|39.6333
destin|US|US-FL|30.3935|-86.4958
detroit lakes|US|US-MN|46.8172|-95.8453
detroit|US|US-MI|42.3314|-83.0457
devils lake|US|US-ND|48.1128|-98.8651
dezful|IR|IR-06|32.3811|48.4058
dhahran|SA|SA-04|26.2886|50.114
dhaka|BD|BD-C|23.7104|90.4074
dibrugarh|IN|IN-AS|27.4799|94.9084
dickinson|US|US-ND|46.8792|-102.7896
diego garcia|IO|IO-U-A|-7.2623|72.3768
diepholz|DE|DE-NI|52.607|8.3703
diest|BE|BE-VBR|50.9892|5.0506
diffa|NE|NE-2|13.3154|12.6114
digby|CA|CA-NS|44.6219|-65.7586
diglipur|IN|IN-AN|13.2667|93
dijon|FR|FR-BFC|47.3134|5.0139
dili|TL|TL-DI|-8.5586|125.5736
dillingham|US|US-AK|59.0397|-158.4575
dillon|US|US-MT|45.2163|-112.6375
dimapur|IN|IN-NL|25.9117|93.7217
dimbokro|CI|CI-LC|6.6468|-4.7052
dinard|FR|FR-BRE|48.6329|-2.0627
dire dawa|ET|ET-DD|9.5931|41.8661
diu|IN|IN-DH|20.7141|70.9822
diyarbak r|TR|TR-21|37.9136|40.2172
djambala|CG|CG-14|-2.5447|14.7533
djanet|DZ|DZ-56|24.5553|9.485
djelfa|DZ|DZ-17|34.6728|3.263
dnipro|UA|UA-12|48.4666|35.0407
dodge center|US|US-MN|44.028|-92.8546
dodge city|US|US-KS|37.7528|-100.0171
dodoma|TZ|TZ-03|-6.1722|35.7395
doha|QA|QA-DA|25.2855|51.531
dole|FR|FR-BFC|47.0923|5.4897
dolna mitropoliya|BG|BG-15|43.4667|24.5333
dolores|AR|AR-B|-36.3154|-57.6755
donalsonville|US|US-GA|31.0405|-84.8791
donaueschingen|DE|DE-BW|47.9551|8.4971
donegal|IE|IE-DL|54.6538|-8.1113
dongola|SD|SD-01|19.1816|30.4769
dori|BF|BF-SEN|14.0333|-0.0333
dortmund|DE|DE-NW|51.5149|7.466
dos hermanas|ES|ES-AN|37.2829|-5.9209
dothan|US|US-AL|31.2232|-85.3905
douala|CM|CM-LT|4.0483|9.7043
douglas|US|US-GA|31.5088|-82.8499
douglas|US|US-WY|42.7597|-105.3822
dover|US|US-DE|39.1582|-75.5244
doylestown|US|US-PA|40.3101|-75.1299
dresden|DE|DE-SN|51.0509|13.7383
driggs|US|US-ID|43.7233|-111.1113
dryden|CA|CA-ON|49.7833|-92.7503
dubai|AE|AE-DU|25.0773|55.3093
dubbo|AU|AU-NSW|-32.2429|148.6048
dublin|IE|IE-D|53.3331|-6.2489
dublin|US|US-GA|32.5404|-82.9037
dublin|US|US-VA|37.1057|-80.6853
dubois|US|US-PA|41.1192|-78.76
dubois|US|US-WY|43.5336|-109.6304
dubrave gornje|BA|BA-BIH|44.4723|18.7269
dubrovnik|HR|HR-19|42.6413|18.1091
dubuque|US|US-IA|42.5006|-90.6646
duchesne|US|US-UT|40.1633|-110.4029
dulles|US|US-VA|39.032|-77.416
duluth|US|US-MN|46.7833|-92.1066
dumaguete city|PH|PH-NER|9.3065|123.3077
dumas|US|US-TX|35.8656|-101.9732
duncan|US|US-OK|34.5023|-97.9578
dundee|GB|GB-SCT|56.4691|-2.9749
dunedin|NZ|NZ-OTA|-45.8742|170.5036
dunkirk|US|US-NY|42.4795|-79.3339
durango|MX|MX-DUR|24.0203|-104.6576
durango|US|US-CO|37.2753|-107.8801
durant|US|US-OK|33.994|-96.3708
durazno|UY|UY-DU|-33.3806|-56.5231
durban|ZA|ZA-NL|-29.8579|31.0292
durgapur|IN|IN-WB|23.5158|87.308
dushanbe|TJ|TJ-DU|38.5358|68.7791
dusseldorf|DE|DE-NW|51.2232|6.7793
dyersburg|US|US-TN|36.0345|-89.3856
dzaoudzi|YT|YT-U-A|-12.7834|45.2569
eagle lake|US|US-TX|29.5897|-96.3336
eagle pass|US|US-TX|28.7091|-100.4995
eagle river|US|US-WI|45.9172|-89.2443
eagle|US|US-CO|39.6553|-106.8286
east albury|AU|AU-NSW|-36.0814|146.9299
east farmingdale|US|US-NY|40.7293|-73.4168
east hampton|US|US-NY|40.9634|-72.1848
east london|ZA|ZA-EC|-33.0153|27.9116
east troy|US|US-WI|42.7853|-88.4051
eastland|US|US-TX|32.4015|-98.8176
eastman|US|US-GA|32.1977|-83.1776
easton|US|US-MD|38.7743|-76.0763
eastover|US|US-SC|33.8768|-80.6929
eastport|US|US-ME|44.9045|-66.9844
eau claire|US|US-WI|44.8114|-91.4985
edenton|US|US-NC|36.0579|-76.6077
edinburg|US|US-TX|26.3017|-98.1633
edmonton|CA|CA-AB|53.5501|-113.4687
edogawa|JP|JP-13|35.6923|139.8731
edremit|TR|TR-10|39.5961|27.0244
edson|CA|CA-AB|53.5835|-116.4356
eenhana|NA|NA-OW|-17.4853|16.3294
effingham|US|US-IL|39.12|-88.5434
egelsbach|DE|DE-HE|49.9679|8.6634
egilssta ir|IS|IS-7|65.2669|-14.3948
eilat|IL|IL-D|29.5581|34.9482
eindhoven|NL|NL-NB|51.4408|5.4778
ekimchan|RU|RU-AMU|53.0687|132.9397
el aaiun|EH|EH-U-A|27.1418|-13.188
el alamein|EG|EG-MT|30.8301|28.955
el arish|EG|EG-SIN|31.1316|33.7984
el bayadh|DZ|DZ-32|33.6832|1.0193
el bolson|AR|AR-R|-41.9605|-71.5334
el borma|TN|TN-83|31.6917|9.2062
el calafate|AR|AR-Z|-50.3407|-72.2768
el centro|US|US-CA|32.792|-115.563
el dorado|US|US-AR|33.2076|-92.6663
el dorado|US|US-KS|37.8172|-96.8622
el fasher|SD|SD-02|13.6279|25.3494
el menia|DZ|DZ-50|30.5756|2.8842
el monte|US|US-CA|34.0686|-118.0276
el obeid|SD|SD-09|13.1842|30.2167
el palomar|AR|AR-B|-34.6177|-58.6015
el paso|US|US-TX|31.7587|-106.4869
el reno|US|US-OK|35.5323|-97.955
el tigre|VE|VE-B|8.889|-64.2527
el vigia|VE|VE-L|8.6135|-71.657
elaz g|TR|TR-23|38.6743|39.2232
elberton|US|US-GA|34.1116|-82.8686
eldoret|KE|KE-27|0.5204|35.2699
elefsina|GR|GR-I|38.0414|23.543
elista|RU|RU-KL|46.3079|44.2554
elizabeth city|US|US-NC|36.2946|-76.2511
elizabethtown|US|US-KY|37.694|-85.8591
elizabethtown|US|US-NC|34.6293|-78.6053
elk city|US|US-OK|35.412|-99.4043
elkhart|US|US-IN|41.682|-85.9767
elkhart|US|US-KS|37.0081|-101.8902
elkins|US|US-WV|38.9259|-79.8467
elko|US|US-NV|40.8324|-115.7631
ellensburg|US|US-WA|46.9965|-120.5478
ellijay|US|US-GA|34.6948|-84.4821
elliot lake|CA|CA-ON|46.3834|-82.6331
ellisras|ZA|ZA-LP|-23.6661|27.7448
ellsworth|US|US-KS|38.7306|-98.2281
ely|US|US-MN|47.9032|-91.8671
ely|US|US-NV|39.2474|-114.8886
embu|KE|KE-14|-0.5399|37.4574
emden|DE|DE-NI|53.3659|7.2085
emerald|AU|AU-QLD|-23.523|148.1578
emmen|CH|CH-LU|47.0782|8.2733
emmonak|US|US-AK|62.7778|-164.5231
emporia|US|US-KS|38.4039|-96.1817
emporia|US|US-VA|36.686|-77.5425
encarnacion|PY|PY-7|-27.3318|-55.8666
enfidha|TN|TN-51|36.1353|10.3808
enid|US|US-OK|36.3956|-97.8784
ennis|US|US-MT|45.3488|-111.7297
enontekio|FI|FI-10|68.3857|23.6322
enschede|NL|NL-OV|52.2183|6.8958
ensenada|MX|MX-BCN|31.8715|-116.6007
entebbe|UG|UG-C|0.0562|32.4795
enterprise|US|US-AL|31.3152|-85.8552
ephrata|US|US-WA|47.3176|-119.5536
epinal|FR|FR-GES|48.1832|6.453
erfurt|DE|DE-TH|50.9773|11.0354
erie|US|US-CO|40.0503|-105.05
erie|US|US-PA|42.1292|-80.0851
ermelo|ZA|ZA-MP|-26.5333|29.9833
errachidia|MA|MA-08|31.9314|-4.4266
erwin|US|US-NC|35.3268|-78.6761
erzincan|TR|TR-24|39.7392|39.4902
erzurum|TR|TR-25|39.9086|41.2769
es senia|DZ|DZ-31|35.6478|-0.624
esbjerg|DK|DK-83|55.4703|8.4519
escanaba|US|US-MI|45.7453|-87.0646
eskisehir|TR|TR-26|39.7767|30.5206
espargos|CV|CV-B|16.7552|-22.9446
esperance|AU|AU-WA|-33.8592|121.8916
esquel|AR|AR-U|-42.9115|-71.3195
esquipulas|GT|GT-CQ|14.5657|-89.3517
essaouira|MA|MA-07|31.5125|-9.77
estevan|CA|CA-SK|49.1334|-102.9842
estherville|US|US-IA|43.4016|-94.8328
eufaula|US|US-AL|31.8913|-85.1455
eugene|US|US-OR|44.0521|-123.0867
eureka|US|US-CA|40.8021|-124.1637
eureka|US|US-KS|37.8239|-96.2892
evanston|US|US-WY|41.2683|-110.9632
evansville|US|US-IN|37.9748|-87.5559
eveleth|US|US-MN|47.4624|-92.5399
everett|US|US-WA|47.979|-122.2021
evergreen|US|US-AL|31.4335|-86.9569
excelsior springs|US|US-MO|39.3392|-94.2261
exeter|GB|GB-ENG|50.7236|-3.5275
exmouth|AU|AU-WA|-21.9306|114.1209
ezhou|CN|CN-42|30.3961|114.8866
fabens|US|US-TX|31.5023|-106.1586
fada ngourma|BF|BF-GOU|12.0616|0.3584
fagernes|NO|NO-34|60.9858|9.2324
fairbanks|US|US-AK|64.8378|-147.7164
fairfax|US|US-SC|32.9591|-81.2365
fairfield|US|US-CA|38.2494|-122.04
fairfield|US|US-IA|41.0086|-91.9627
fairfield|US|US-IL|38.3789|-88.3598
fairford|GB|GB-ENG|51.7082|-1.7813
fairhope|US|US-AL|30.523|-87.9033
fairmont|US|US-MN|43.6522|-94.4611
faisalabad|PK|PK-PB|31.4155|73.0897
faizabad|IN|IN-UP|26.7755|82.1502
fakfak|ID|ID-PB|-2.9248|132.2981
falconara marittima|IT|IT-57|43.6256|13.3995
falfurrias|US|US-TX|27.227|-98.1442
fallon|US|US-NV|39.4735|-118.7774
falls city|US|US-NE|40.0608|-95.6019
falmouth|US|US-KY|38.6767|-84.3302
falmouth|US|US-MA|41.5515|-70.6147
farafangana|MG|MG-F|-22.8222|47.8262
farah|AF|AF-FRA|32.3745|62.1164
faranah|GN|GN-F|10.0404|-10.7434
fargo|US|US-ND|46.8772|-96.7898
faribault|US|US-MN|44.295|-93.2688
farmington|US|US-MO|37.7809|-90.4218
farmington|US|US-NM|36.7281|-108.2187
farmville|US|US-VA|37.3021|-78.3919
farnborough|GB|GB-ENG|51.2942|-0.7556
faro|PT|PT-08|37.0187|-7.9272
farsund|NO|NO-42|58.0948|6.8047
fasa|IR|IR-07|28.9383|53.6482
fassberg|DE|DE-NI|52.8985|10.1674
fauville|FR|FR-NOR|49.6526|0.592
faya largeau|TD|TD-BO|17.9257|19.1043
fayetteville|US|US-AR|36.0626|-94.1574
fayetteville|US|US-NC|35.0527|-78.8784
fayetteville|US|US-TN|35.152|-86.5705
fayzabad|AF|AF-BDS|37.1166|70.58
feldkirchen bei graz|AT|AT-6|47.0167|15.45
fergana|UZ|UZ-FA|40.3842|71.7843
fergus falls|US|US-MN|46.283|-96.0776
fernandina beach|US|US-FL|30.6697|-81.4626
ferno|IT|IT-25|45.615|8.757
ferrara|IT|IT-45|44.838|11.6206
fianarantsoa|MG|MG-F|-21.4527|47.0857
figari|FR|FR-COR|41.4879|9.1301
fillmore|US|US-UT|38.9689|-112.3235
findlay|US|US-OH|41.0442|-83.6499
firenze|IT|IT-52|43.7793|11.2463
fitchburg|US|US-MA|42.5834|-71.8023
fitzgerald|US|US-GA|31.7149|-83.2526
flagstaff|US|US-AZ|35.1981|-111.6513
flemingsburg|US|US-KY|38.4223|-83.7338
flin flon|CA|CA-MB|54.767|-101.8743
flint|US|US-MI|43.0125|-83.6875
flippin|US|US-AR|36.279|-92.5971
florala|US|US-AL|31.0052|-86.328
flora|US|US-IL|38.6689|-88.4856
florence|US|US-OR|43.9826|-124.0998
florence|US|US-SC|34.1954|-79.7626
florennes|BE|BE-WNA|50.2513|4.6064
florianopolis|BR|BR-SC|-27.5967|-48.5492
floro|NO|NO-46|61.5996|5.0328
flying fish cove|CX|CX-U-A|-10.4217|105.6791
foggia|IT|IT-75|41.4585|15.5519
fond du lac|US|US-WI|43.775|-88.4388
forde|NO|NO-46|61.4522|5.8572
forest city|US|US-IA|43.2625|-93.6372
forest hill|AU|AU-NSW|-35.1481|147.4671
forli|IT|IT-45|44.2218|12.0414
formosa|AR|AR-P|-26.1849|-58.1731
forsyth|US|US-MT|46.2664|-106.6778
fort belvoir|US|US-VA|38.7119|-77.1459
fort benton|US|US-MT|47.8183|-110.6674
fort bragg|US|US-NC|35.139|-79.006
fort carson|US|US-CO|38.7375|-104.7889
fort cavazos|US|US-TX|31.1349|-97.7756
fort chipewyan|CA|CA-AB|58.7222|-111.1205
fort de france|MQ|MQ-U-A|14.6037|-61.0742
fort dodge|US|US-IA|42.4975|-94.168
fort drum|US|US-NY|44.0584|-75.7619
fort good hope|CA|CA-NT|66.257|-128.6374
fort knox|US|US-KY|37.8911|-85.9636
fort lauderdale|US|US-FL|26.1223|-80.1434
fort leonard wood|US|US-MO|37.7057|-92.1572
fort liard|CA|CA-NT|60.2395|-123.4737
fort madison|US|US-IA|40.6298|-91.3151
fort mcmurray|CA|CA-AB|56.7268|-111.381
fort mcpherson|CA|CA-NT|67.4386|-134.8854
fort meade|US|US-MD|39.1082|-76.7432
fort morgan|US|US-CO|40.2503|-103.7999
fort myers|US|US-FL|26.6217|-81.8406
fort nelson|CA|CA-BC|58.8053|-122.7002
fort payne|US|US-AL|34.4442|-85.7197
fort pierce|US|US-FL|27.4467|-80.3256
fort portal|UG|UG-W|0.6617|30.2748
fort rucker|US|US-AL|31.3428|-85.7154
fort scott|US|US-KS|37.8398|-94.7083
fort simpson|CA|CA-NT|61.8627|-121.3516
fort smith|CA|CA-NT|60.0044|-111.8887
fort smith|US|US-AR|35.3859|-94.3985
fort stockton|US|US-TX|30.894|-102.8793
fort wayne|US|US-IN|41.1306|-85.1289
fort worth|US|US-TX|32.7254|-97.3208
fort yukon|US|US-AK|66.5647|-145.2739
fortaleza|BR|BR-CE|-3.7172|-38.5431
fortuna|US|US-CA|40.5982|-124.1573
fosston|US|US-MN|47.5764|-95.7514
foumban|CM|CM-OU|5.7266|10.8987
foz do iguacu|BR|BR-PR|-25.5478|-54.5881
franceville|GA|GA-2|-1.6333|13.5836
francistown|BW|BW-FR|-21.17|27.5078
frankfort|US|US-IN|40.2795|-86.5108
frankfort|US|US-KY|38.2009|-84.8733
frankfort|US|US-MI|44.6336|-86.2345
frankfort|ZA|ZA-FS|-27.2789|28.497
frankfurt am main|DE|DE-HE|50.1155|8.6842
frankfurt am main|DE|DE-RP|50.1155|8.6842
franklin|US|US-NC|35.1823|-83.3815
franklin|US|US-PA|40.5834|-80.0878
franklin|US|US-VA|36.6777|-76.9225
fredericksburg|US|US-TX|30.2752|-98.872
fredericksburg|US|US-VA|38.3032|-77.4605
frederick|US|US-MD|39.4143|-77.4105
frederick|US|US-OK|34.392|-99.0184
fredericton|CA|CA-NB|45.9454|-66.6656
freeland|US|US-MI|43.525|-84.1228
freeport|BS|BS-FP|26.5333|-78.7
freeport|US|US-IL|42.2967|-89.6212
freetown|SL|SL-N|8.4871|-13.2356
fremont|US|US-MI|43.4675|-85.942
fremont|US|US-NE|41.4333|-96.4981
french lick|US|US-IN|38.5489|-86.62
frenchville|US|US-ME|47.2809|-68.3798
fresno|US|US-CA|36.7477|-119.7724
friday harbor|US|US-WA|48.5343|-123.0171
friedrichshafen|DE|DE-BW|47.6569|9.4755
fritzlar|DE|DE-HE|51.1318|9.2756
front royal|US|US-VA|38.9182|-78.1944
frosinone|IT|IT-62|41.6398|13.3411
fryeburg|US|US-ME|44.0165|-70.9806
fujairah|AE|AE-FU|25.1164|56.3414
fukui|JP|JP-18|36.0644|136.2226
fukuoka|JP|JP-40|33.6|130.4167
fullerton|US|US-CA|33.8703|-117.9253
fulton|US|US-NY|43.3229|-76.4172
funafuti|TV|TV-FUN|-8.5242|179.1942
funchal|PT|PT-30|32.6657|-16.9255
fussa|JP|JP-13|35.7367|139.3236
futaleufu|CL|CL-LL|-43.1849|-71.8672
fuzhou|CN|CN-35|26.0614|119.3061
fuzuli|AZ|AZ-FUZ|39.6009|47.1453
gabala|AZ|AZ-QAB|40.9814|47.8458
gabes|TN|TN-81|33.8815|10.0982
gaborone|BW|BW-GA|-24.6545|25.9086
gachsaran|IR|IR-17|30.3586|50.7981
gadsden|US|US-AL|34.0143|-86.0064
gafsa|TN|TN-71|34.425|8.7842
gagnoa|CI|CI-SM|6.1319|-5.9506
gainesville|US|US-FL|29.6516|-82.3248
gainesville|US|US-GA|34.2979|-83.8241
gainesville|US|US-TX|33.6259|-97.1333
gaithersburg|US|US-MD|39.1434|-77.2014
galatina|IT|IT-75|40.1742|18.1703
galesburg|US|US-IL|40.9478|-90.3712
gallatin|US|US-TN|36.3884|-86.4467
galliano|US|US-LA|29.4422|-90.2992
gallivare|SE|SE-BD|67.1339|20.6528
gallup|US|US-NM|35.5281|-108.7426
galveston|US|US-TX|29.3014|-94.7977
gambell|US|US-AK|63.7792|-171.7346
gamboma|CG|CG-14|-1.8764|15.8644
gameti|CA|CA-NT|64.112|-117.353
gander|CA|CA-NL|48.9562|-54.6165
gangneung|KR|KR-42|37.7527|128.8724
ganja|AZ|AZ-GA|40.6816|46.3613
ganzhou|CN|CN-36|25.8466|114.9326
gaoua|BF|BF-PON|10.3314|-3.182
gao|ML|ML-7|16.2717|-0.0447
garden city|US|US-KS|37.9717|-100.8727
garissa|KE|KE-07|-0.4527|39.646
garoua|CM|CM-NO|9.3014|13.3977
garowe|SO|SO-NU|8.4021|48.4828
gary|US|US-IN|41.5934|-87.3464
gasan|PH|PH-MAD|13.3237|121.8468
gaspe|CA|CA-QC|48.8334|-64.4819
gastonia|US|US-NC|35.2621|-81.1873
gatesville|US|US-TX|31.4352|-97.7439
gatineau|CA|CA-QC|45.4772|-75.7016
gaya|IN|IN-BR|24.7969|85.0039
gaya|NE|NE-3|11.8844|3.4492
gaylord|US|US-MI|45.0275|-84.6747
gaziantep|TR|TR-27|37.0594|37.3825
gaziemir|TR|TR-35|38.3239|27.1292
gazipasa|TR|TR-07|36.2694|32.3179
gdansk|PL|PL-PM|54.3523|18.6491
geilenkirchen|DE|DE-NW|50.9675|6.1176
gemena|CD|CD-SU|3.2565|19.7723
geneina|SD|SD-12|13.4526|22.4473
general pico|AR|AR-L|-35.6593|-63.7579
general santos|PH|PH-SCO|6.1128|125.1717
geneva|CH|CH-GE|46.2022|6.1457
genk|BE|BE-VLI|50.965|5.5008
genova|IT|IT-42|44.4048|8.9444
george town|KY|KY-GC|19.2866|-81.3744
george west|US|US-TX|28.3325|-98.1175
georgetown|GY|GY-DE|6.8045|-58.1553
georgetown|US|US-DE|38.6901|-75.3855
georgetown|US|US-KY|38.2098|-84.5588
georgetown|US|US-SC|33.3768|-79.2945
georgetown|US|US-TX|30.6327|-97.6772
george|ZA|ZA-WC|-33.963|22.4617
geraldton|CA|CA-ON|49.7267|-86.9484
getafe|ES|ES-MD|40.3057|-3.7329
ghadames|LY|LY-NL|30.1337|9.5007
ghanzi|BW|BW-GH|-21.6978|21.6458
ghat|LY|LY-GT|24.9633|10.18
ghedi|IT|IT-25|45.402|10.2768
ghinnir|ET|ET-OR|7.1395|40.7108
gibraltar|GI|GI-U-A|36.1447|-5.3526
giddings|US|US-TX|30.1827|-96.9364
gievres|FR|FR-CVL|47.2785|1.6694
gifu|JP|JP-21|35.4229|136.7604
gila bend|US|US-AZ|32.9478|-112.7168
gillam|CA|CA-MB|56.3475|-94.7081
gillette|US|US-WY|44.2911|-105.5022
gilmer|US|US-TX|32.7288|-94.9424
gimli|CA|CA-MB|50.6336|-96.9907
gioia del colle|IT|IT-75|40.7997|16.923
girardot|CO|CO-CUN|4.3008|-74.8075
girona|ES|ES-CT|41.9831|2.8249
gisborne|NZ|NZ-GIS|-38.6533|178.0042
gisenyi|RW|RW-04|-1.7028|29.2564
gjoa haven|CA|CA-NU|68.626|-95.8784
gladstone|AU|AU-QLD|-23.8485|151.2577
glasgow|GB|GB-SCT|55.8652|-4.2576
glasgow|US|US-KY|36.9959|-85.9119
glasgow|US|US-MT|48.197|-106.6367
glen ullin|US|US-ND|46.815|-101.8299
glencoe|US|US-MN|44.7691|-94.1516
glendale|US|US-AZ|33.5386|-112.186
glendive|US|US-MT|47.1053|-104.7125
glens falls|US|US-NY|43.3095|-73.644
glenwood|US|US-MN|45.6502|-95.3898
gobabis|NA|NA-OH|-22.4534|18.9716
gobernador gordillo|AR|AR-F|-30.3594|-66.3139
gobernador gregores|AR|AR-Z|-48.7506|-70.2474
gode|ET|ET-SO|5.9506|43.5519
goiania|BR|BR-GO|-16.6786|-49.2539
gokceada|TR|TR-17|40.2011|25.909
gokwe|ZW|ZW-MI|-18.2048|28.9349
gold beach|US|US-OR|42.4073|-124.4218
gold coast|AU|AU-QLD|-28.0003|153.4309
golden|CA|CA-BC|51.3|-116.9689
goldsboro|US|US-NC|35.3849|-77.9928
goma|CD|CD-NK|-1.6741|29.2285
gombe|NG|NG-GO|10.2897|11.1673
gomel|BY|BY-HO|52.4345|30.9754
gonabad|IR|IR-09|34.3529|58.6837
gondia|IN|IN-MM|21.4603|80.1921
gonzales|US|US-LA|30.2385|-90.9201
gonzales|US|US-TX|29.5016|-97.4525
gooding|US|US-ID|42.9388|-114.7131
goodland|US|US-KS|39.3508|-101.7102
goodyear|US|US-AZ|33.4353|-112.3582
gorakhpur|IN|IN-UP|26.7663|83.3689
gordonsville|US|US-VA|38.1374|-78.1878
gordon|US|US-NE|42.8047|-102.2032
gore bay|CA|CA-ON|45.9127|-82.4617
gore|ET|ET-OR|8.15|35.5333
gorgan|IR|IR-27|36.8427|54.4439
gorna oryahovitsa|BG|BG-04|43.1278|25.7017
gorno altaysk|RU|RU-AL|51.9606|85.9189
gorontalo|ID|ID-GO|0.5375|123.0625
goshen|US|US-IN|41.5823|-85.8344
goteborg|SE|SE-Q|57.7072|11.9668
gotenba|JP|JP-22|35.3186|138.9434
goto|JP|JP-42|32.6842|128.8068
goure|NE|NE-7|13.9835|10.2704
governors harbour|BS|BS-CE|25.1667|-76.2333
gqeberha|ZA|ZA-EC|-33.9611|25.6149
graaff reinet|ZA|ZA-EC|-32.2521|24.5308
graben|DE|DE-BY|48.1873|10.8222
grafenwohr|DE|DE-BY|49.7173|11.9065
grafton|AU|AU-NSW|-29.681|152.9339
grafton|US|US-ND|48.4122|-97.4106
graham|US|US-TX|33.1071|-98.5895
granada|ES|ES-AN|37.1882|-3.6067
granbury|US|US-TX|32.4421|-97.7942
granby|US|US-CO|40.0861|-105.9395
grand forks|US|US-ND|47.9253|-97.0328
grand island|US|US-NE|40.925|-98.342
grand junction|US|US-CO|39.0639|-108.5506
grand marais|US|US-MN|47.7505|-90.3343
grand prairie|US|US-TX|32.746|-96.9978
grand rapids|US|US-MI|42.9634|-85.6681
grand rapids|US|US-MN|47.2372|-93.5302
grande prairie|CA|CA-AB|55.1667|-118.8027
grangeville|US|US-ID|45.9266|-116.1224
granite falls|US|US-MN|44.81|-95.5456
grantham|GB|GB-ENG|52.9115|-0.6418
grants pass|US|US-OR|42.4393|-123.3307
grants|US|US-NM|35.1476|-107.8526
grant|US|US-NE|40.8419|-101.7252
grass valley|US|US-CA|39.2191|-121.0611
gravenhurst|CA|CA-ON|44.9168|-79.3663
grayling|US|US-MI|44.6614|-84.7147
great bend|US|US-KS|38.3645|-98.7648
great falls|US|US-MT|47.5002|-111.3008
great yarmouth|GB|GB-ENG|52.6083|1.7305
greeley|US|US-CO|40.4233|-104.7091
green bay|US|US-WI|44.5192|-88.0198
greencastle|US|US-IN|39.6445|-86.8647
greeneville|US|US-TN|36.1632|-82.831
greensboro|US|US-GA|33.5757|-83.1824
greensboro|US|US-NC|36.0726|-79.792
greenville|US|US-AL|31.8296|-86.6177
greenville|US|US-IL|38.8923|-89.4131
greenville|US|US-KY|37.2012|-87.1789
greenville|US|US-MS|33.409|-91.0598
greenville|US|US-NC|35.6127|-77.3663
greenville|US|US-SC|34.8526|-82.394
greenville|US|US-TX|33.1385|-96.1108
greenwood|CA|CA-NS|44.9741|-64.9317
greenwood|US|US-MS|33.5162|-90.1795
greenwood|US|US-SC|34.1954|-82.1618
grenada|US|US-MS|33.769|-89.8084
grenchen|CH|CH-SO|47.1921|7.3959
grenoble|FR|FR-ARA|45.1787|5.7148
greven|DE|DE-NW|52.0936|7.594
greybull|US|US-WY|44.4891|-108.0562
greytown|ZA|ZA-NL|-29.0641|30.5928
griffin|US|US-GA|33.2468|-84.2641
griffith|AU|AU-NSW|-34.2885|146.0509
grimsby|GB|GB-ENG|53.5654|-0.0755
grinnell|US|US-IA|41.743|-92.7224
groningen|NL|NL-DR|53.2192|6.5667
grootfontein|NA|NA-OD|-19.5733|18.1003
grosseto|IT|IT-52|42.763|11.1094
groton|US|US-CT|41.3501|-72.0784
grottaglie|IT|IT-75|40.5369|17.4372
grove|US|US-OK|36.5937|-94.7691
grozny|RU|RU-CE|43.312|45.689
grudziadz|PL|PL-KP|53.4841|18.7537
guadalajara|MX|MX-JAL|20.6774|-103.3475
guajara mirim|BR|BR-RO|-10.7836|-65.3355
gualeguaychu|AR|AR-E|-33.0078|-58.5184
guanaja|HN|HN-IB|16.4419|-85.8872
guanare|VE|VE-P|9.0393|-69.7336
guangzhou|CN|CN-44|23.1167|113.25
guantanamo|CU|CU-14|20.1444|-75.2092
guapi|CO|CO-CAU|2.5708|-77.8854
guaratingueta|BR|BR-SP|-22.8164|-45.1925
guaruja|BR|BR-SP|-23.9931|-46.2564
guasdualito|VE|VE-C|7.2424|-70.7323
guatemala city|GT|GT-GU|14.6407|-90.5133
guayaquil|EC|EC-G|-2.1962|-79.8862
guayaramerin|BO|BO-B|-10.8258|-65.3581
guaymas|MX|MX-SON|27.9199|-110.8989
guelmim|MA|MA-10|28.987|-10.0574
guemar|DZ|DZ-39|33.4853|6.7969
guernsey|US|US-WY|42.2697|-104.7416
guidonia|IT|IT-62|41.9936|12.7224
guilin|CN|CN-45|25.2802|110.2964
guiuan|PH|PH-EAS|11.0309|125.7234
guiyang|CN|CN-52|26.5833|106.7167
gulf shores|US|US-AL|30.246|-87.7008
gulfport|US|US-MS|30.3674|-89.0928
gulu|UG|UG-N|2.7746|32.299
gunnison|US|US-CO|38.5458|-106.9253
gunpo|KR|KR-41|37.3675|126.9469
gunsan|KR|KR-45|35.9786|126.7114
guntersville|US|US-AL|34.3582|-86.2945
gunungsitoli|ID|ID-SU|1.2888|97.6143
gurayat|SA|SA-12|31.3318|37.3428
gusau|NG|NG-ZA|12.1702|6.6641
gustavia|BL|BL-U-A|17.895|-62.851
guthrie|US|US-OK|35.8789|-97.4253
guwahati|IN|IN-AS|26.1844|91.7458
guymon|US|US-OK|36.6828|-101.4815
guzara|AF|AF-HER|34.2122|62.2124
gwadar|PK|PK-BA|25.1216|62.3254
gwalior|IN|IN-MP|26.2298|78.1734
gwangju|KR|KR-29|35.1547|126.9156
gweru|ZW|ZW-MI|-19.45|29.8167
gwinner|US|US-ND|46.2258|-97.6626
gwinn|US|US-MI|46.2811|-87.441
gyor|HU|HU-GS|47.6833|17.6351
gyumri|AM|AM-SH|40.7931|43.8464
hachinohe|JP|JP-02|40.5|141.5
hagatna|GU|GU-U-A|13.4757|144.7489
hagerstown|US|US-MD|39.6418|-77.72
haidong|CN|CN-63|36.48|102.4164
haifa|IL|IL-HA|32.813|34.9993
haikou|CN|CN-46|20.0342|110.3465
hailey|US|US-ID|43.5196|-114.3153
hailuoto|FI|FI-14|65.009|24.7139
hail|SA|SA-06|27.5219|41.6907
haines|US|US-AK|59.236|-135.4453
haiphong|VN|VN-RRD|20.8648|106.6835
hakkari|TR|TR-30|37.5744|43.7408
hakodate|JP|JP-01|41.7758|140.7367
haleyville|US|US-AL|34.2265|-87.6214
half moon bay|US|US-CA|37.4636|-122.4286
halifax|CA|CA-NS|44.6427|-63.5769
halifax|US|US-NC|36.3285|-77.5894
hallock|US|US-MN|48.7744|-96.9464
halmstad|SE|SE-N|56.6745|12.8568
hamadan|IR|IR-13|34.7992|48.5146
hamamatsu|JP|JP-22|34.7|137.7333
hamburg|DE|DE-HH|53.5507|9.993
hamilton|BM|BM-U-A|32.2949|-64.783
hamilton|CA|CA-ON|43.2501|-79.8496
hamilton|NZ|NZ-WKO|-37.7833|175.2833
hamilton|US|US-MT|46.2469|-114.1604
hamilton|US|US-NY|42.827|-75.5446
hamilton|US|US-OH|39.3995|-84.5613
hamilton|US|US-TX|31.7038|-98.1239
hami|CN|CN-65|42.8339|93.506
hammerfest|NO|NO-56|70.6631|23.6809
hammond|US|US-LA|30.5046|-90.4629
hampton|US|US-GA|33.3871|-84.283
hampton|US|US-IA|42.7419|-93.2024
hampton|US|US-VA|37.0299|-76.3452
hanamaki|JP|JP-03|39.3833|141.1167
hana|US|US-HI|20.7581|-155.9903
hancock|US|US-MI|47.1269|-88.581
hanford|US|US-CA|36.3275|-119.6457
hangzhou|CN|CN-33|30.2937|120.1614
hannibal|US|US-MO|39.7084|-91.3585
hannover|DE|DE-NI|52.3705|9.7332
hanoi|VN|VN-RRD|21.0245|105.8412
hanover|US|US-VA|37.7665|-77.3703
harare|ZW|ZW-HA|-17.8277|31.0534
harbin|CN|CN-23|45.75|126.65
harbor springs|US|US-MI|45.4317|-84.992
hardinsburg|US|US-KY|37.7801|-86.4605
hardin|US|US-MT|45.7325|-107.612
hargeisa|SO|SO-WO|9.56|44.065
harlan|US|US-IA|41.653|-95.3256
harlingen|US|US-TX|26.1906|-97.6961
harrisburg|US|US-IL|37.7384|-88.5406
harrisburg|US|US-PA|40.2737|-76.8844
harrisonville|US|US-MO|38.6533|-94.3488
harrison|US|US-AR|36.2298|-93.1077
harrison|US|US-OH|39.261|-84.815
hartford|US|US-CT|41.7637|-72.6851
hartsville|US|US-SC|34.374|-80.0734
harvey|US|US-ND|47.7697|-99.9354
hassi messaoud|DZ|DZ-30|31.6804|6.0729
hastings|US|US-NE|40.5861|-98.3884
hat yai|TH|TH-90|7.0084|100.4767
hatteras|US|US-NC|35.2193|-75.6902
hattiesburg|US|US-MS|31.3271|-89.2903
havana|CU|CU-03|23.133|-82.383
havana|CU|CU-15|23.133|-82.383
havre saint pierre|CA|CA-QC|50.2434|-63.6026
havre|US|US-MT|48.55|-109.6841
hawassa|ET|ET-XSD|7.0621|38.4763
hawthorne|US|US-CA|33.9164|-118.3526
hawthorne|US|US-NV|38.5246|-118.6246
hay river|CA|CA-NT|60.8156|-115.7999
hayden|US|US-CO|40.4953|-107.2573
hays|US|US-KS|38.8792|-99.3268
hayward|US|US-CA|37.6688|-122.0808
hayward|US|US-WI|46.013|-91.4846
hazen|US|US-ND|47.2945|-101.6227
hazlehurst|US|US-GA|31.8696|-82.5943
hazleton|US|US-PA|40.9584|-75.9746
headland|US|US-AL|31.3513|-85.3422
healy|US|US-AK|63.8569|-148.9661
hearne|US|US-TX|30.8785|-96.593
hebbronville|US|US-TX|27.3069|-98.6803
heber|US|US-UT|40.5069|-111.4132
hebron|US|US-NE|40.1664|-97.5859
hecklingen|DE|DE-ST|51.8471|11.5342
hefei|CN|CN-34|31.8639|117.2808
helena|US|US-MT|46.5927|-112.0361
helsinki|FI|FI-18|60.1695|24.9355
helston|GB|GB-ENG|50.1032|-5.2704
hemet|US|US-CA|33.7476|-116.9731
henderson|US|US-KY|37.8362|-87.59
henderson|US|US-TX|32.1532|-94.7994
hengchun|TW|TW-PIF|22.0042|120.7439
henties bay|NA|NA-ER|-22.1161|14.2839
heraklion|GR|GR-M|35.3279|25.1434
hereford|US|US-TX|34.8152|-102.3993
hermiston|US|US-OR|45.8404|-119.2895
hermosillo|MX|MX-SON|29.0887|-110.9668
hervey bay|AU|AU-QLD|-25.2876|152.7694
hettinger|US|US-ND|46.0014|-102.6368
hibbing|US|US-MN|47.4272|-92.9377
hickory|US|US-NC|35.7332|-81.3412
higashikagura|JP|JP-01|43.6966|142.4514
higashine|JP|JP-06|38.4389|140.4006
high level|CA|CA-AB|58.5169|-117.136
higuerote|VE|VE-M|10.4829|-66.101
hill city|US|US-KS|39.3647|-99.8421
hillsboro|US|US-TX|32.011|-97.13
hillsdale|US|US-MI|41.9201|-84.6305
hillsville|US|US-VA|36.7626|-80.7348
hilo|US|US-HI|19.7299|-155.0907
hilton head island|US|US-SC|32.1938|-80.7382
hinckley|US|US-MN|46.0113|-92.9444
hinesville|US|US-GA|31.8469|-81.5959
hiroshima|JP|JP-34|34.4|132.45
hisar|IN|IN-HR|29.1539|75.7229
hit|IQ|IQ-AN|33.6366|42.8277
ho chi minh city|VN|VN-SE|10.823|106.6297
hobart|AU|AU-TAS|-42.8794|147.3294
hobart|US|US-OK|35.0295|-99.0931
hobbs|US|US-NM|32.7026|-103.136
hodeida|YE|YE-HU|14.7978|42.9545
hoedspruit|ZA|ZA-LP|-24.3512|30.9533
hoffman|US|US-NC|35.0324|-79.5475
hofn|IS|IS-8|64.2539|-15.2121
hofuf|SA|SA-04|25.3647|49.5876
hofu|JP|JP-35|34.05|131.5667
hof|DE|DE-BY|50.313|11.9126
hohenems|AT|AT-8|47.3612|9.6869
hohenfels|DE|DE-BY|49.204|11.8484
hohhot|CN|CN-15|40.8106|111.6522
hohn|DE|DE-SH|54.2998|9.5046
holdrege|US|US-NE|40.4403|-99.3698
holguin|CU|CU-11|20.8872|-76.2631
holland|US|US-MI|42.7875|-86.1089
hollister|US|US-CA|36.8525|-121.4016
hollywood|US|US-FL|26.0112|-80.1495
holyoke|US|US-CO|40.5844|-102.3024
holzdorf|DE|DE-BR|51.7787|13.1276
homerville|US|US-GA|31.0366|-82.7471
homer|US|US-AK|59.6425|-151.5494
homestead|US|US-FL|25.4687|-80.4776
hondarribia|ES|ES-PV|43.3686|-1.7962
hondo|US|US-TX|29.3475|-99.1414
hong kong|HK|HK-NT|22.2783|114.1747
honiara|SB|SB-GU|-9.4333|159.95
honningsvag|NO|NO-56|70.9821|25.9704
honolulu|US|US-HI|21.3069|-157.8583
hood river|US|US-OR|45.7054|-121.5215
hoogerheide|NL|NL-NB|51.4242|4.325
hook|GB|GB-ENG|51.368|-0.3065
hoonah|US|US-AK|58.11|-135.4436
hooper bay|US|US-AK|61.5311|-166.0967
hope|CA|CA-BC|49.383|-121.4414
hoquiam|US|US-WA|46.9809|-123.8893
horn|AU|AU-QLD|-10.6065|142.2816
horseshoe bay|US|US-TX|30.5443|-98.3739
horta|PT|PT-20|38.5374|-28.6261
hot springs|US|US-AR|34.5037|-93.0552
hot springs|US|US-SD|43.4317|-103.4744
hot springs|US|US-VA|37.9996|-79.8317
hotan|CN|CN-65|37.1093|79.9343
houghton lake|US|US-MI|44.3147|-84.7648
houlton|US|US-ME|46.1262|-67.8403
houma|US|US-LA|29.5958|-90.7195
houston|US|US-TX|29.7633|-95.3633
howell|US|US-MI|42.6073|-83.9294
ho|GH|GH-TV|6.6008|0.4713
hrodna|BY|BY-HR|53.6758|23.8289
hua hin|TH|TH-76|12.5707|99.9588
hualien city|TW|TW-HUA|23.9769|121.6044
huambo|AO|AO-HUA|-12.7761|15.7392
huanuco|PE|PE-HUC|-9.9288|-76.2399
huatulco|MX|MX-OAX|15.8329|-96.3208
hubballi|IN|IN-KA|15.3478|75.1338
hudson bay|CA|CA-SK|52.85|-102.3842
huehuetenango|GT|GT-HU|15.321|-91.47
hue|VN|VN-NC|16.4619|107.5955
hughenden|AU|AU-QLD|-20.844|144.2003
hugoton|US|US-KS|37.1753|-101.3496
hugo|US|US-OK|34.0107|-95.5097
hultsfred|SE|SE-H|57.4882|15.8436
huntingburg|US|US-IN|38.2989|-86.955
huntingdon|US|US-TN|36.0006|-88.4281
huntington|US|US-IN|40.8831|-85.4975
huntington|US|US-WV|38.4193|-82.4451
huntsville|US|US-AL|34.7304|-86.5859
huntsville|US|US-TX|30.7235|-95.5508
hurghada|EG|EG-BA|27.2574|33.8129
huron|US|US-SD|44.3633|-98.2143
husavik|IS|IS-6|66.0415|-17.3383
hutchinson|US|US-KS|38.0608|-97.9298
hutchinson|US|US-MN|44.8877|-94.3697
hyannis|US|US-MA|41.6529|-70.2828
hyderabad|IN|IN-TG|17.384|78.4564
hyderabad|PK|PK-SD|25.3969|68.3772
hyeres|FR|FR-PAC|43.1204|6.1286
iasi|RO|RO-IS|47.1667|27.6
ibadan|NG|NG-OY|7.3776|3.9059
ibague|CO|CO-TOL|4.4357|-75.2029
iba|PH|PH-ZMB|15.3276|119.978
ibiza|ES|ES-IB|38.9088|1.433
idabel|US|US-OK|33.8957|-94.8263
idaho falls|US|US-ID|43.4666|-112.0341
ie|JP|JP-47|26.7097|127.8092
ifran|MA|MA-03|33.5267|-5.1102
igarka|RU|RU-KYA|67.4655|86.6027
igd r|TR|TR-76|39.9237|44.045
igloolik|CA|CA-NU|69.3777|-81.7999
igualada|ES|ES-CT|41.581|1.6172
iki|JP|JP-42|33.7829|129.7209
ilam|IR|IR-16|33.6374|46.4227
ilebo|CD|CD-KS|-4.3311|20.5864
ilheus|BR|BR-BA|-14.7991|-39.0323
ilinden|MK|MK-008|41.993|21.5808
ili|CN|CN-65|43.9569|80.8503
illesheim|DE|DE-BY|49.4802|10.3817
illizi|DZ|DZ-33|26.4833|8.4667
ilo|PE|PE-MOQ|-17.6318|-71.3411
ilulissat|GL|GL-AV|69.2198|-51.0986
immokalee|US|US-FL|26.4187|-81.4173
imperatriz|BR|BR-MA|-5.5264|-47.4917
imperial beach|US|US-CA|32.5839|-117.1131
imperial|US|US-CA|32.8476|-115.5694
imperial|US|US-NE|40.5169|-101.6432
impfondo|CG|CG-7|1.618|18.0598
imphal|IN|IN-MN|24.8081|93.9442
in salah|DZ|DZ-57|27.1968|2.4791
independence|US|US-IA|42.4686|-91.8893
independence|US|US-KS|37.2242|-95.7083
indian springs|US|US-NV|36.5697|-115.6706
indianapolis|US|US-IN|39.7684|-86.158
indiana|US|US-PA|40.6215|-79.1525
indianola|US|US-MS|33.451|-90.6551
indore|IN|IN-MP|22.7179|75.8333
inezgane|MA|MA-09|30.3554|-9.5364
inhambane|MZ|MZ-I|-23.865|35.3833
innsbruck|AT|AT-7|47.2627|11.3945
inongo|CD|CD-MN|-1.9275|18.2881
international falls|US|US-MN|48.6011|-93.411
inukjuak|CA|CA-QC|58.4547|-78.1014
inuvik|CA|CA-NT|68.3617|-133.7282
invercargill|NZ|NZ-STL|-46.4|168.35
inverness|GB|GB-SCT|57.4791|-4.224
inverness|US|US-FL|28.8358|-82.3304
inyokern|US|US-CA|35.6469|-117.8126
ioannina|GR|GR-D|39.6634|20.8519
iola|US|US-KS|37.9245|-95.4
iowa city|US|US-IA|41.6611|-91.5302
iowa falls|US|US-IA|42.5225|-93.2513
ipatinga|BR|BR-MG|-19.4683|-42.5367
ipiales|CO|CO-NAR|0.825|-77.6397
ipoh|MY|MY-08|4.5841|101.0829
ipswich|GB|GB-ENG|52.0592|1.1555
iqaluit|CA|CA-NU|63.747|-68.5173
iquique|CL|CL-TA|-20.2133|-70.1503
iquitos|PE|PE-LOR|-3.7481|-73.2529
iranshahr|IR|IR-11|27.2025|60.6848
irkutsk|RU|RU-IRK|52.2957|104.2908
ironwood|US|US-MI|46.4547|-90.171
isafjor ur|IS|IS-4|66.0748|-23.135
ise|JP|JP-24|34.4833|136.7
isfahan|IR|IR-10|32.6525|51.6746
ishigaki|JP|JP-47|24.3448|124.1572
ishinomaki|JP|JP-04|38.4167|141.3
isiolo|KE|KE-11|0.3546|37.5822
isle of islay|GB|GB-SCT|55.7853|-6.2389
islip|US|US-NY|40.7298|-73.2104
isoka|ZM|ZM-10|-10.1606|32.6335
isola di capo rizzuto|IT|IT-78|38.9584|17.0924
isparta|TR|TR-32|37.7644|30.5522
istanbul|TR|TR-34|41.0138|28.9497
istrana|IT|IT-34|45.6769|12.1012
istres|FR|FR-PAC|43.5135|4.9875
itacoatiara|BR|BR-AM|-3.1431|-58.4442
itaituba|BR|BR-PA|-4.2761|-55.9836
ithaca|US|US-NY|42.4406|-76.4966
itumbiara|BR|BR-GO|-18.4192|-49.2153
iuka|US|US-MS|34.8118|-88.19
ivalo|FI|FI-10|68.6599|27.5389
ivano frankivsk|UA|UA-26|48.9231|24.7125
ivanovo|RU|RU-IVA|56.9999|40.9726
iwakuni|JP|JP-35|34.163|132.22
ixtapa|MX|MX-GRO|17.6678|-101.6416
ixtepec|MX|MX-OAX|16.5605|-95.1037
izumo|JP|JP-32|35.3667|132.7667
jabalpur|IN|IN-MP|23.167|79.9501
jacareacanga|BR|BR-PA|-6.2222|-57.7528
jachal|AR|AR-J|-30.2416|-68.7466
jacksboro|US|US-TN|36.3301|-84.1838
jacksonville|US|US-AR|34.8662|-92.1101
jacksonville|US|US-FL|30.3322|-81.6556
jacksonville|US|US-IL|39.7339|-90.229
jacksonville|US|US-NC|34.7541|-77.4302
jacksonville|US|US-TX|31.9638|-95.2705
jackson|US|US-CA|38.3488|-120.7741
jackson|US|US-KY|37.8251|-84.8708
jackson|US|US-MI|42.2459|-84.4013
jackson|US|US-MN|43.6208|-94.9886
jackson|US|US-MS|32.2988|-90.1848
jackson|US|US-OH|39.052|-82.6365
jackson|US|US-TN|35.6145|-88.8139
jackson|US|US-WY|43.4799|-110.7624
jacobabad|PK|PK-SD|28.2819|68.4376
jaen|PE|PE-CAJ|-5.7073|-78.8078
jaffna|LK|LK-4|9.6685|80.0074
jaffrey|US|US-NH|42.814|-72.0231
jagdalpur|IN|IN-CT|19.0814|82.0213
jagel|DE|DE-SH|54.4565|9.5376
jaipur|IN|IN-RJ|26.9196|75.7878
jakarta|ID|ID-BT|-6.2146|106.8451
jakarta|ID|ID-JK|-6.2146|106.8451
jalalabad|AF|AF-NAN|34.4265|70.4515
jalgaon|IN|IN-MM|21.0029|75.566
jalpaiguri|IN|IN-WB|26.5167|88.7333
jamestown|SH|SH-SH|-15.9249|-5.7182
jamestown|US|US-ND|46.9105|-98.7084
jamestown|US|US-NY|42.097|-79.2353
jammu|IN|IN-JK|32.7353|74.8617
jamnagar|IN|IN-GJ|22.4729|70.0667
jamsa|FI|FI-08|61.8642|25.19
jamshedpur|IN|IN-JH|22.8028|86.1855
jam|IR|IR-18|27.8298|52.3252
janesville|US|US-WI|42.6828|-89.0187
jashore|BD|BD-D|23.1697|89.2137
jasper|US|US-AL|33.8312|-87.2775
jasper|US|US-GA|34.4679|-84.4291
jasper|US|US-TX|30.9202|-93.9966
jauja|PE|PE-JUN|-11.7758|-75.4966
jeddah|SA|SA-02|21.4901|39.1862
jefferson city|US|US-MO|38.5767|-92.1735
jeffersonville|US|US-IN|38.2776|-85.7372
jefferson|US|US-GA|34.1171|-83.5724
jefferson|US|US-NC|36.4204|-81.4734
jeju city|KR|KR-49|33.5097|126.5219
jennings|US|US-LA|30.2224|-92.6571
jerez de la frontera|ES|ES-AN|36.6865|-6.1361
jerome|US|US-ID|42.7241|-114.5186
jesup|US|US-GA|31.6079|-81.8863
jiayuguan|CN|CN-62|39.8112|98.2862
jieyang|CN|CN-44|23.5418|116.3658
jijiga|ET|ET-SO|9.35|42.8
jimma|ET|ET-OR|7.6734|36.8344
jinan|CN|CN-37|36.6683|116.9972
jinja|UG|UG-E|0.439|33.2032
jinotega|NI|NI-JI|13.091|-86.0023
jizan|SA|SA-09|16.8892|42.5511
joao pessoa|BR|BR-PB|-7.115|-34.8631
jodhpur|IN|IN-RJ|26.2684|73.0059
joensuu|FI|FI-13|62.6012|29.7632
johannesburg|ZA|ZA-GT|-26.2023|28.0436
john day|US|US-OR|44.416|-118.953
johnson city|US|US-KS|37.5706|-101.751
johnstown|US|US-NY|43.0067|-74.3676
johnstown|US|US-PA|40.3267|-78.922
johor bahru|MY|MY-01|1.4655|103.7578
joint base lewis mcchord|US|US-WA|47.1079|-122.5769
joinville|BR|BR-SC|-26.3044|-48.8456
joliet|US|US-IL|41.5252|-88.0834
jonesboro|US|US-AR|35.8423|-90.7043
jonesville|US|US-VA|36.689|-83.111
jonkoping|SE|SE-F|57.7815|14.1562
joplin|US|US-MO|37.0842|-94.5133
jordan|US|US-MT|47.3208|-106.9101
jorhat|IN|IN-AS|26.7575|94.2031
joseph|US|US-OR|45.3543|-117.2296
jos|NG|NG-PL|9.9285|8.8921
juanjui|PE|PE-SAM|-7.177|-76.7277
juazeiro do norte|BR|BR-CE|-7.2131|-39.3153
jubail|SA|SA-04|27.0174|49.6225
juba|SS|SS-EC|4.8517|31.5825
juiz de fora|BR|BR-MG|-21.7642|-43.3503
juliaca|PE|PE-PUN|-15.5|-70.1333
jumla|NP|NP-P6|29.2747|82.1838
junction|US|US-TX|30.4894|-99.772
juneau|US|US-AK|58.3019|-134.4197
juneau|US|US-WI|43.4056|-88.7051
jwaneng|BW|BW-JW|-24.6017|24.7281
kabompo|ZM|ZM-06|-13.5927|24.2008
kabul|AF|AF-KAB|34.5281|69.1723
kabwe|ZM|ZM-02|-14.4469|28.4464
kadapa|IN|IN-AP|14.48|78.8235
kadugli|SD|SD-13|11.0111|29.7183
kaduna|NG|NG-KD|10.5264|7.4388
kaedi|MR|MR-04|16.1507|-13.5058
kagoshima|JP|JP-46|31.5667|130.55
kahramanmaras|TR|TR-46|37.5847|36.9264
kahului|US|US-HI|20.8893|-156.4729
kailua kona|US|US-HI|19.6402|-155.9991
kaimana|ID|ID-PB|-3.6635|133.7649
kajaani|FI|FI-05|64.2273|27.7285
kakamega|KE|KE-37|0.2842|34.7523
kake|US|US-AK|56.9758|-133.9472
kalaburagi|IN|IN-KA|17.3358|76.8376
kalaleh|IR|IR-27|37.379|55.493
kalamata|GR|GR-J|37.0391|22.1127
kalamazoo|US|US-MI|42.2917|-85.5872
kalemie|CD|CD-TA|-5.9475|29.1947
kalibo|PH|PH-AKL|11.7086|122.3648
kaliningrad|RU|RU-KGD|54.7064|20.511
kalispell|US|US-MT|48.1958|-114.3129
kalmar|SE|SE-H|56.6616|16.3616
kaluga|RU|RU-KLU|54.5306|36.27
kamenica nad cirochou|SK|SK-PV|48.9314|21.997
kamloops|CA|CA-BC|50.6665|-120.3192
kanab|US|US-UT|37.0475|-112.5263
kananga|CD|CD-KC|-5.8962|22.4166
kanazawa|JP|JP-17|36.6|136.6167
kandahar|AF|AF-KAN|31.6133|65.7101
kandi|BJ|BJ-AL|11.1342|2.9386
kandla|IN|IN-GJ|23.0333|70.2167
kaneohe|US|US-HI|21.3999|-157.7989
kangerlussuaq|GL|GL-QA|67.0088|-50.6894
kangiqsualujjuaq|CA|CA-QC|58.6914|-65.9525
kangiqsujuaq|CA|CA-QC|61.5985|-71.9603
kangra|IN|IN-HP|32.0914|76.2627
kankakee|US|US-IL|41.12|-87.8611
kannur|IN|IN-KL|11.8675|75.3576
kanoya|JP|JP-46|31.3833|130.85
kano|NG|NG-KN|12.0001|8.5167
kanpur|IN|IN-UP|26.4652|80.3498
kansas city|US|US-MO|39.0997|-94.5786
kaohsiung|TW|TW-KHH|22.6163|120.3133
kaolack|SN|SN-FK|14.152|-16.0726
kaoma|ZM|ZM-01|-14.7833|24.8
kapolei|US|US-HI|21.3356|-158.0582
kapuskasing|CA|CA-ON|49.4169|-82.4331
karachi|PK|PK-SD|24.8608|67.0104
karaganda|KZ|KZ-KAR|49.8019|73.1021
karaj|IR|IR-30|35.8327|50.9915
karasburg|NA|NA-KA|-28.0166|18.748
kardla|EE|EE-39|58.9978|22.7492
kariba|ZW|ZW-MW|-16.5167|28.8
karlovy vary|CZ|CZ-KA|50.2327|12.8712
karlsborg|SE|SE-Q|58.5372|14.5047
karlstad|SE|SE-S|59.3793|13.5036
karonga|MW|MW-KR|-9.9333|33.9333
karratha|AU|AU-WA|-20.7376|116.8463
karshi|UZ|UZ-QA|38.8606|65.7891
kars|TR|TR-36|40.5983|43.0855
kartepe|TR|TR-41|40.7522|30.0235
karup|DK|DK-82|56.3067|9.1684
kasama|ZM|ZM-05|-10.2129|31.1808
kasane|BW|BW-CH|-17.8016|25.1602
kasempa|ZM|ZM-06|-13.4584|25.8338
kasese|UG|UG-W|0.1833|30.0833
kashan|IR|IR-10|33.9824|51.4277
kashgar|CN|CN-65|39.4672|75.9868
kashmar|IR|IR-09|35.2383|58.4656
kassala|SD|SD-05|15.451|36.4
kastamonu|TR|TR-37|41.3781|33.7753
kathmandu|NP|NP-P3|27.7017|85.3206
katowice|PL|PL-SL|50.2597|19.0217
katsina|NG|NG-KT|12.9908|7.6018
kauhava|FI|FI-03|63.103|23.0713
kaunakakai|US|US-HI|21.0894|-157.0225
kaunas|LT|LT-KU|54.9016|23.9091
kautokeino|NO|NO-56|69.0125|23.0412
kavala|GR|GR-A|40.9396|24.4069
kawambwa|ZM|ZM-04|-9.7915|29.0791
kayes|ML|ML-1|14.4478|-11.4439
kayseri|TR|TR-38|38.7322|35.4853
kazan|RU|RU-TA|55.7887|49.1221
kearney|US|US-NE|40.6995|-99.0815
kebri dahar|ET|ET-SO|6.74|44.2781
kecskemet|HU|HU-BK|46.9062|19.6913
kedougou|SN|SN-TC|12.5556|-12.1808
keene|US|US-NH|42.9337|-72.2781
keetmanshoop|NA|NA-KA|-26.5765|18.1336
keila|EE|EE-37|59.3036|24.4131
kekaha|US|US-HI|21.9669|-159.7119
kelowna|CA|CA-BC|49.8831|-119.4857
kelso|US|US-WA|46.1468|-122.9084
kemerovo|RU|RU-KEM|55.3542|86.1044
kemmerer|US|US-WY|41.7925|-110.5377
kenai|US|US-AK|60.5544|-151.2583
kenansville|US|US-NC|34.9624|-77.9622
kenbridge|US|US-VA|36.9621|-78.125
kendallville|US|US-IN|41.4414|-85.265
kenedy|US|US-TX|28.8192|-97.8486
kenitra|MA|MA-04|34.261|-6.5802
kennett|US|US-MO|36.2362|-90.0556
kenora|CA|CA-ON|49.7674|-94.4898
kenosha|US|US-WI|42.5847|-87.8212
kenton|US|US-OH|40.647|-83.6096
keokuk|US|US-IA|40.3973|-91.3849
kericho|KE|KE-35|-0.3677|35.2831
kerki|TM|TM-L|37.8408|65.2064
kerkyra|GR|GR-F|39.6244|19.9202
kermanshah|IR|IR-05|34.3142|47.065
kerman|IR|IR-08|30.2832|57.0788
kerrville|US|US-TX|30.0474|-99.1403
kerteh|MY|MY-11|4.5141|103.4483
keshod|IN|IN-GJ|21.3033|70.2486
ketapang|ID|ID-KB|-1.8386|109.9773
ketchikan|US|US-AK|55.3418|-131.6476
key west|US|US-FL|24.5552|-81.7816
keystone heights|US|US-FL|29.7861|-82.0315
khabarovsk|RU|RU-KHA|48.462|135.0971
khajuraho|IN|IN-MP|24.8481|79.9335
khamis mushait|SA|SA-14|18.3|42.7333
khandwa|IN|IN-MP|21.8243|76.3509
khanty mansiysk|RU|RU-KHM|61.0019|69.0273
kharkiv|UA|UA-63|49.9818|36.2548
khark|IR|IR-18|29.2614|50.3306
khartoum|SD|SD-03|15.5518|32.5324
khasab|OM|OM-MU|26.1799|56.2477
khatanga|RU|RU-KYA|71.98|102.4711
kherson|UA|UA-65|46.637|32.6146
khon kaen|TH|TH-40|16.4467|102.833
khorixas|NA|NA-KU|-20.3771|14.962
khoy|IR|IR-04|38.5503|44.9521
khujand|TJ|TJ-SU|40.2826|69.6222
kidal|ML|ML-8|18.4435|1.4092
kidlington|GB|GB-ENG|51.8217|-1.2886
kiel|DE|DE-SH|54.3213|10.1349
kiev|UA|UA-32|50.4547|30.5238
kiffa|MR|MR-03|16.6207|-11.4021
kigali|RW|RW-01|-1.9499|30.0589
kigoma|TZ|TZ-08|-4.8769|29.6267
kikai|JP|JP-46|28.3167|129.9333
kikwit|CD|CD-KL|-5.041|18.8162
kill devil hills|US|US-NC|36.0307|-75.676
killdeer|US|US-ND|47.372|-102.7541
killeen|US|US-TX|31.1171|-97.7278
kilwa masoko|TZ|TZ-12|-8.9251|39.5131
kimball|US|US-NE|41.2358|-103.663
kimberley|ZA|ZA-NC|-28.7323|24.7623
kindersley|CA|CA-SK|51.4668|-109.1682
kindu|CD|CD-MA|-2.9437|25.9224
king cove|US|US-AK|55.0609|-162.3185
kingman|US|US-AZ|35.1894|-114.053
kings lynn|GB|GB-ENG|52.7517|0.3952
kingsford|US|US-MI|45.795|-88.0721
kingston|CA|CA-ON|44.2298|-76.481
kingston|JM|JM-01|17.997|-76.7936
kingstown|VC|VC-04|13.1553|-61.2274
kingstree|US|US-SC|33.6677|-79.8306
kingsville|US|US-TX|27.5159|-97.8561
kinngait|CA|CA-NU|64.2338|-76.5437
kinshasa|CD|CD-KN|-4.3276|15.3136
kinston|US|US-NC|35.2627|-77.5816
kipnuk|US|US-AK|59.9389|-164.0414
kirensk|RU|RU-IRK|57.7756|108.1154
kirkenes|NO|NO-56|69.7271|30.0458
kirksville|US|US-MO|40.1948|-92.5833
kirkuk|IQ|IQ-TS|35.4681|44.3922
kirkwall|GB|GB-SCT|58.9848|-2.9587
kiruna|SE|SE-BD|67.8557|20.2251
kisangani|CD|CD-TO|0.5153|25.191
kisarazu|JP|JP-12|35.3833|139.9325
kisii|KE|KE-45|-0.6817|34.7667
kissidougou|GN|GN-F|9.1848|-10.0999
kisumu|KE|KE-42|-0.1022|34.7617
kitakyushu|JP|JP-40|33.8518|130.8503
kitale|KE|KE-26|1.0157|35.0062
kittila|FI|FI-10|67.6647|24.8936
klagenfurt am worthersee|AT|AT-2|46.6247|14.3053
klamath falls|US|US-OR|42.2249|-121.7817
klawock|US|US-AK|55.5522|-133.0958
kleine brogel|BE|BE-VLI|51.1727|5.4506
knob noster|US|US-MO|38.7667|-93.5585
knoxville|US|US-IA|41.3208|-93.1094
knoxville|US|US-TN|35.9606|-83.9207
knox|US|US-IN|41.2959|-86.625
kobe|JP|JP-28|34.6913|135.183
kochi|IN|IN-KL|9.9399|76.2602
kodiak|US|US-AK|57.7885|-152.4053
kogalym|RU|RU-KHM|62.2654|74.4791
kokomo|US|US-IN|40.4864|-86.1336
kokshetau|KZ|KZ-AKM|53.2841|69.3936
koksijde|BE|BE-VWV|51.1164|2.6377
kolhapur|IN|IN-MM|16.6956|74.2317
kolkata|IN|IN-WB|22.5626|88.363
koln|DE|DE-NW|50.9333|6.95
kolwezi|CD|CD-LU|-10.7148|25.4667
komatsushima|JP|JP-36|34|134.5833
kompong cham|KH|KH-3|11.9934|105.4635
konarak|IR|IR-11|25.3604|60.3995
kongolo|CD|CD-TA|-5.3853|27.0003
konya|TR|TR-42|37.8714|32.4846
korhogo|CI|CI-SV|9.458|-5.6296
kosice|SK|SK-KI|48.7144|21.258
kostanay|KZ|KZ-KUS|53.2144|63.6246
kota baharu|MY|MY-03|6.1236|102.2433
kota kinabalu|MY|MY-12|5.9749|116.0724
kota|IN|IN-RJ|25.1825|75.8391
kotlas|RU|RU-ARK|61.2566|46.6537
kotlik|US|US-AK|63.033|-163.5563
kotzebue|US|US-AK|66.8985|-162.5981
koulamoutou|GA|GA-7|-1.1367|12.464
koumac|NC|NC-02|-20.5667|164.2833
kozani|GR|GR-C|40.2993|21.7898
krabi|TH|TH-81|8.0726|98.9105
kralendijk|BQ|BQ-BO|12.15|-68.2667
kraljevo|RS|RS-18|43.7258|20.6894
krasnodar|RU|RU-KDA|45.0453|38.9818
krasnoyarsk|RU|RU-KYA|56.0374|92.9314
kremmling|US|US-CO|40.0589|-106.3889
kribi|CM|CM-SU|2.9373|9.9077
kristiansand|NO|NO-42|58.1467|7.9956
kristianstad|SE|SE-M|56.0313|14.1524
kryvyi rih|UA|UA-12|47.9057|33.394
kuala terengganu|MY|MY-11|5.3302|103.1408
kuantan|MY|MY-06|3.8077|103.326
kuching|MY|MY-13|1.55|110.3333
kudat|MY|MY-12|6.8873|116.8236
kugaaruk|CA|CA-NU|68.5341|-89.825
kugluktuk|CA|CA-NU|67.8274|-115.0965
kuito|AO|AO-BIE|-12.3833|16.9333
kukes|AL|AL-07|42.0769|20.4219
kulob|TJ|TJ-KT|37.9146|69.7845
kumamoto|JP|JP-43|32.8059|130.6918
kumasi|GH|GH-AH|6.6885|-1.6244
kumejima|JP|JP-47|26.3405|126.805
kunduz|AF|AF-KDZ|36.729|68.857
kunming|CN|CN-53|25.0389|102.7183
kununurra|AU|AU-WA|-15.7782|128.7421
kupang|ID|ID-NT|-10.1708|123.6069
kuressaare|EE|EE-74|58.2538|22.4922
kursk|RU|RU-KRS|51.7269|36.1846
kushinagar|IN|IN-UP|26.7413|83.8869
kushiro|JP|JP-01|42.975|144.3747
kuta|ID|ID-BA|-8.7233|115.1723
kuujjuaq|CA|CA-QC|58.1073|-68.3997
kuujjuarapik|CA|CA-QC|55.2759|-77.7624
kuusamo|FI|FI-14|65.9645|29.1888
kuwait city|KW|KW-FA|29.367|47.9743
kwethluk|US|US-AK|60.8104|-161.425
kyiv|UA|UA-30|50.4547|30.5238
kyzylorda|KZ|KZ-KZY|44.8528|65.5092
la ceiba|HN|HN-AT|15.7667|-86.8333
la chaux de fonds|CH|CH-NE|47.0999|6.8259
la crosse|US|US-WI|43.8014|-91.2396
la esperanza|HN|HN-IN|14.3016|-88.1672
la grande|US|US-OR|45.3246|-118.0877
la grange|US|US-TX|29.9055|-96.8766
la junta|US|US-CO|37.985|-103.5438
la paz|MX|MX-BCS|24.1423|-110.3132
la plata|AR|AR-B|-34.9213|-57.9544
la porte|US|US-IN|41.6077|-86.7139
la porte|US|US-TX|29.6658|-95.0194
la quiaca|AR|AR-Y|-22.1045|-65.5965
la rioja|AR|AR-F|-29.4133|-66.8564
la roche sur yon|FR|FR-PDL|46.6697|-1.4276
la rochelle|FR|FR-NAQ|46.1631|-1.1522
la romana|DO|DO-12|18.4233|-68.9663
la ronge|CA|CA-SK|55.1001|-105.2842
la toma|EC|EC-L|-3.9866|-79.3576
la verne|US|US-CA|34.1008|-117.7678
laage|DE|DE-MV|53.9263|12.3494
labasa|FJ|FJ-N|-16.4332|179.3645
labe|GN|GN-L|11.3182|-12.2833
laboulaye|AR|AR-X|-34.1269|-63.3908
labuan|MY|MY-15|5.2803|115.2475
lachin|AZ|AZ-LAC|39.6374|46.5498
lacon|US|US-IL|41.0248|-89.4112
ladysmith|US|US-WI|45.463|-91.104
ladysmith|ZA|ZA-NL|-28.5587|29.779
laem ngop|TH|TH-23|12.1713|102.3947
lae|PG|PG-MPL|-6.7233|146.9961
lafayette|US|US-GA|34.7048|-85.2819
lafayette|US|US-LA|30.2241|-92.0198
lafayette|US|US-TN|36.5212|-86.0264
laghouat|DZ|DZ-03|33.8|2.8651
lago agrio|EC|EC-U|0.086|-76.8953
lago vista|US|US-TX|30.4602|-97.9883
lagoa santa|BR|BR-MG|-19.6301|-43.9009
lagos|NG|NG-LA|6.4541|3.3947
lagrange|US|US-GA|33.0393|-85.0313
lahaina|US|US-HI|20.8753|-156.6798
lahore|PK|PK-PB|31.558|74.3507
lahr schwarzwald|DE|DE-BW|48.3404|7.8689
lakatamia|CY|CY-02|35.1176|33.3254
lake charles|US|US-LA|30.2131|-93.2044
lake city|US|US-FL|30.1897|-82.6393
lake havasu city|US|US-AZ|34.4839|-114.3224
lake wales|US|US-FL|27.9014|-81.5859
lakehurst|US|US-NJ|40.0146|-74.3113
lakeland|US|US-FL|28.0395|-81.9498
lakeview|US|US-OR|42.1888|-120.3458
lakin|US|US-KS|37.9406|-101.2549
lakselv|NO|NO-56|70.0513|24.9718
lamar|US|US-CO|38.0872|-102.6207
lambarene|GA|GA-3|-0.7001|10.2406
lambertville|US|US-MI|41.7659|-83.628
lamerd|IR|IR-07|27.334|53.179
lamesa|US|US-TX|32.7376|-101.951
lamezia terme|IT|IT-78|38.9626|16.3094
lamoni|US|US-IA|40.6228|-93.9341
lampasas|US|US-TX|31.0638|-98.1817
lampedusa|IT|IT-82|35.5014|12.6096
lamu|KE|KE-05|-2.2717|40.902
lanai city|US|US-HI|20.8276|-156.924
lancaster|US|US-CA|34.698|-118.1367
lancaster|US|US-OH|39.7137|-82.5993
lancaster|US|US-PA|40.0379|-76.3055
lancaster|US|US-SC|34.7204|-80.7709
lancaster|US|US-TX|32.5921|-96.7561
lander|US|US-WY|42.833|-108.7307
landivisiau|FR|FR-BRE|48.5091|-4.0691
langdon|US|US-ND|48.76|-98.3682
langkawi|MY|MY-02|6.3265|99.8432
lankaran|AZ|AZ-LA|38.7543|48.8506
lannion|FR|FR-BRE|48.7326|-3.4566
lansing|US|US-MI|42.7325|-84.5555
lanzhou|CN|CN-62|36.057|103.8399
laoag city|PH|PH-ILN|18.1978|120.5957
lappeenranta|FI|FI-02|61.0587|28.1887
laramie|US|US-WY|41.3114|-105.5911
laredo|US|US-TX|27.5064|-99.5075
larnaca|CY|CY-04|34.9221|33.6279
larned|US|US-KS|38.1806|-99.0987
lar|IR|IR-07|27.6834|54.3417
las cruces|US|US-NM|32.3123|-106.7783
las tunas|CU|CU-10|20.9614|-76.9519
las vegas|US|US-NM|35.5939|-105.2239
las vegas|US|US-NV|36.175|-115.1372
lastourville|GA|GA-7|-0.8174|12.7082
latacunga|EC|EC-X|-0.9342|-78.6152
latakia|SY|SY-LA|35.5313|35.7909
latina|IT|IT-62|41.4661|12.9043
latrobe|US|US-PA|40.3212|-79.3795
launceston|AU|AU-TAS|-41.4388|147.1347
laupheim|DE|DE-BW|48.2279|9.8787
laurel|US|US-MS|31.6941|-89.1306
laurel|US|US-MT|45.6691|-108.7715
laurens|US|US-SC|34.499|-82.0143
lausanne|CH|CH-VD|46.516|6.6328
laval|FR|FR-PDL|48.0725|-0.7702
lawrenceburg|US|US-TN|35.2423|-87.3347
lawrenceville|US|US-GA|33.9562|-83.988
lawrenceville|US|US-IL|38.7292|-87.6817
lawrenceville|US|US-VA|36.7577|-77.8469
lawrence|US|US-KS|38.9717|-95.2352
lawrence|US|US-MA|42.707|-71.1631
lawton|US|US-OK|34.6087|-98.3903
le cannet des maures|FR|FR-PAC|43.3924|6.3397
le havre|FR|FR-NOR|49.4935|0.1079
le mans|FR|FR-PDL|48.0021|0.2025
le mars|US|US-IA|42.7942|-96.1656
le touquet paris plage|FR|FR-HDF|50.5243|1.5857
leadville|US|US-CO|39.2508|-106.2925
lebanon|US|US-MO|37.6806|-92.6638
lebanon|US|US-NH|43.6423|-72.2518
lebanon|US|US-TN|36.2081|-86.2911
leeds|GB|GB-ENG|53.7965|-1.5478
lees summit|US|US-MO|38.9108|-94.3822
leesburg|US|US-FL|28.8108|-81.8779
leesburg|US|US-VA|39.1157|-77.5636
leeuwarden|NL|NL-FR|53.2027|5.8097
lehighton|US|US-PA|40.8337|-75.7138
leh|IN|IN-LA|34.165|77.584
leirvik|NO|NO-46|59.7798|5.5005
leknes|NO|NO-18|68.1475|13.6115
lelystad|NL|NL-FL|52.5083|5.475
lemmon|US|US-SD|45.9408|-102.1593
lemoore|US|US-CA|36.3008|-119.7829
lencois|BR|BR-BA|-12.5631|-41.39
leoti|US|US-KS|38.4797|-101.3588
lerwick|GB|GB-SCT|60.1534|-1.1443
les iles de la madeleine|CA|CA-QC|47.3821|-61.8597
lesquin|FR|FR-HDF|50.5823|3.119
lethbridge|CA|CA-AB|49.7|-112.8186
lethem|GY|GY-UT|3.3726|-59.7997
leticia|CO|CO-AMA|-4.2108|-69.9394
leuchars|GB|GB-SCT|56.3817|-2.8825
levaldigi|IT|IT-21|44.5574|7.6222
levelland|US|US-TX|33.5873|-102.378
lewisburg|US|US-TN|35.4492|-86.7889
lewisburg|US|US-WV|37.8018|-80.4456
lewisport|US|US-KY|37.937|-86.9022
lewiston|US|US-ID|46.4166|-117.0177
lewistown|US|US-MT|47.0625|-109.4282
lexington|US|US-KY|37.9887|-84.4777
lexington|US|US-NC|35.824|-80.2534
lexington|US|US-NE|40.7808|-99.7415
libby|US|US-MT|48.3883|-115.556
liberal|US|US-KS|37.0431|-100.921
liberec|CZ|CZ-LI|50.7671|15.0562
liberia|CR|CR-G|10.6352|-85.4378
liberty|US|US-TX|30.058|-94.7955
libreville|GA|GA-1|0.3924|9.4536
lichinga|MZ|MZ-A|-13.3128|35.2406
lidkoping|SE|SE-Q|58.5052|13.1577
lielvarde|LV|LV-067|56.7207|24.8074
liepaja|LV|LV-112|56.5047|21.0109
lihue|US|US-HI|21.9812|-159.3721
lima|PE|PE-LIM|-12.0432|-77.0282
lima|US|US-OH|40.7426|-84.1052
limon|CR|CR-L|9.9907|-83.036
limon|US|US-CO|39.2639|-103.6922
lincolnton|US|US-NC|35.4738|-81.2545
lincoln|GB|GB-ENG|53.2268|-0.5379
lincoln|US|US-CA|38.8916|-121.293
lincoln|US|US-IL|40.1484|-89.3648
lincoln|US|US-NE|40.8|-96.667
linden|US|US-NJ|40.6221|-74.2446
linguere|SN|SN-LG|15.3953|-15.1193
linkoping|SE|SE-E|58.4109|15.6216
linton|US|US-ND|46.2667|-100.2329
linz|AT|AT-4|48.3064|14.2861
lipetsk|RU|RU-LIP|52.5876|39.5515
lira|UG|UG-N|2.2499|32.8999
lisbon|PT|PT-11|38.7251|-9.1498
lismore|AU|AU-NSW|-28.8135|153.2773
litchfield|US|US-IL|39.1753|-89.6543
litchfield|US|US-MN|45.1272|-94.528
little falls|US|US-MN|45.9763|-94.3625
little rock|US|US-AR|34.7465|-92.2896
live oak|US|US-FL|30.295|-82.984
livermore|US|US-CA|37.6819|-121.768
liverpool|GB|GB-ENG|53.4106|-2.9779
livingstone|ZM|ZM-07|-17.8419|25.8543
livingston|US|US-MT|45.6624|-110.561
livingston|US|US-TN|36.3834|-85.323
ljungbyhed|SE|SE-M|56.0744|13.2401
llano|US|US-TX|30.7594|-98.675
lleida|ES|ES-CT|41.6167|0.6222
lloydminster|CA|CA-AB|53.2724|-110.0226
locarno|CH|CH-TI|46.1709|8.7995
lock haven|US|US-PA|41.137|-77.4469
lodja|CD|CD-SA|-3.521|23.6005
lodwar|KE|KE-23|3.1199|35.5964
lodz|PL|PL-LD|51.7706|19.4739
logansport|US|US-IN|40.7545|-86.3567
logan|US|US-UT|41.7355|-111.8344
lolak|ID|ID-SA|0.8755|124.0098
lome|TG|TG-M|6.1287|1.2215
lompoc|US|US-CA|34.6392|-120.4579
london|CA|CA-ON|42.9834|-81.233
london|GB|GB-ENG|51.5085|-0.1257
london|US|US-KY|37.129|-84.0833
london|US|US-OH|39.8865|-83.4482
londrina|BR|BR-PR|-23.3103|-51.1628
lone pine|US|US-CA|35.678|-119.2293
long beach|US|US-CA|33.767|-118.1892
long prairie|US|US-MN|45.9747|-94.8656
longmont|US|US-CO|40.1672|-105.1019
longreach|AU|AU-QLD|-23.4421|144.2492
longview|US|US-TX|32.5007|-94.7405
longyearbyen|NO|NO-21|78.2233|15.6469
lordsburg|US|US-NM|32.3504|-108.7087
loreto|MX|MX-BCS|26.0122|-111.3489
los alamitos|US|US-CA|33.8031|-118.0726
los alamos|US|US-NM|35.8881|-106.307
los angeles|CL|CL-BI|-37.4697|-72.3537
los angeles|US|US-CA|34.0522|-118.2437
los mochis|MX|MX-SIN|25.791|-108.9982
lossiemouth|GB|GB-SCT|57.7214|-3.2834
louisa|US|US-VA|38.0251|-78.0042
louisburg|US|US-NC|36.099|-78.3011
louisville|US|US-GA|33.0015|-82.4112
louisville|US|US-KY|38.2542|-85.7594
loveland|US|US-CO|40.3978|-105.075
lovelock|US|US-NV|40.1794|-118.4735
luanda|AO|AO-LUA|-8.8368|13.2343
luang namtha|LA|LA-LM|20.9486|101.4019
lubango|AO|AO-HUI|-14.9172|13.4925
lubbock|US|US-TX|33.5779|-101.8552
lubeck|DE|DE-SH|53.8689|10.6873
lublin|PL|PL-LU|51.2506|22.5701
lubumbashi|CD|CD-HK|-11.6609|27.4794
lucenec|SK|SK-BC|48.3325|19.6671
lucknow|IN|IN-UP|26.8393|80.9231
luderitz|NA|NA-KA|-26.6481|15.1538
ludington|US|US-MI|43.9553|-86.4526
luena|AO|AO-MOX|-11.7833|19.9167
lufkin|US|US-TX|31.3382|-94.7291
luganville|VU|VU-SAM|-15.5199|167.1624
lulea|SE|SE-BD|65.5841|22.1547
lumberton|US|US-NC|34.6183|-79.0105
lumberton|US|US-NJ|39.966|-74.8052
lundazi|ZM|ZM-03|-12.2929|33.1782
luray|US|US-VA|38.6654|-78.4594
lusaka|ZM|ZM-09|-15.4067|28.2871
lusk|US|US-WY|42.7625|-104.4522
luton|GB|GB-ENG|51.8797|-0.4175
luverne|US|US-MN|43.6541|-96.2128
luxembourg|LU|LU-L|49.6098|6.1327
luxor|EG|EG-LX|25.6989|32.6421
lviv|UA|UA-46|49.8383|24.0232
lycksele|SE|SE-AC|64.5954|18.6735
lynchburg|US|US-VA|37.4138|-79.1422
lyndonville|US|US-VT|44.5337|-72.0031
lyons|US|US-KS|38.345|-98.2017
maastricht|NL|NL-LI|50.8483|5.6889
mabalacat|PH|PH-PAM|15.223|120.5712
mabaruma|GY|GY-BA|8.2038|-59.7812
macae|BR|BR-RJ|-22.3848|-41.7832
macapa|BR|BR-AP|0.0389|-51.0664
macara|EC|EC-L|-4.3818|-79.9452
macas|EC|EC-S|-2.3074|-78.1203
maceio|BR|BR-AL|-9.6658|-35.7353
macenta|GN|GN-N|8.5435|-9.471
mackay|AU|AU-QLD|-21.1534|149.1655
mackenzie|CA|CA-BC|55.3364|-123.0937
macomb|US|US-IL|40.4592|-90.6718
macon|US|US-GA|32.8407|-83.6324
madang|PG|PG-MPM|-5.2215|145.787
madera|US|US-CA|36.9613|-120.0607
madisonville|US|US-TN|35.5198|-84.3635
madison|US|US-IN|38.7359|-85.38
madison|US|US-MS|32.4618|-90.1154
madison|US|US-SD|44.0061|-97.1139
madison|US|US-WI|43.0731|-89.4012
madras|US|US-OR|44.6335|-121.1295
madrid|ES|ES-MD|40.4165|-3.7026
madurai|IN|IN-TN|9.919|78.1195
mae hong son|TH|TH-58|19.3003|97.9685
mafeking|ZA|ZA-NW|-25.8652|25.6442
mafraq|JO|JO-MA|32.3429|36.208
magadan|RU|RU-MAG|59.5627|150.8021
magdeburg|DE|DE-ST|52.1313|11.6319
magnitogorsk|RU|RU-BA|53.3981|59.0066
magnolia|US|US-AR|33.2671|-93.2393
mahajanga|MG|MG-M|-15.7167|46.3167
mahanoro|MG|MG-A|-19.9|48.8
mahshahr|IR|IR-06|30.5566|49.1885
maiduguri|NG|NG-BO|11.8469|13.1571
maine soroa|NE|NE-2|13.2114|12.0241
maintirano|MG|MG-M|-18.0635|44.0295
maiquetia|VE|VE-X|10.5945|-66.9562
makabana|CG|CG-9|-3.4633|12.6056
makassar|ID|ID-SN|-5.1486|119.4319
makhachkala|RU|RU-DA|42.9778|47.5003
makindu|KE|KE-17|-2.2781|37.8187
makokou|GA|GA-6|0.5738|12.8642
makoua|CG|CG-8|0.0069|15.6333
makurdi|NG|NG-BE|7.7338|8.5214
malabar|US|US-FL|28.0036|-80.5656
malabo|GQ|GQ-BN|3.7558|8.7817
malacca|MY|MY-04|2.196|102.2405
malad city|US|US-ID|42.1916|-112.2508
malaga|ES|ES-AN|36.7202|-4.4203
malanje|AO|AO-MAL|-9.5401|16.341
malargue|AR|AR-M|-35.4779|-69.5852
malatya|TR|TR-44|38.3502|38.3167
malayer|IR|IR-13|34.3016|48.8217
malden|US|US-MO|36.557|-89.9665
maldonado|UY|UY-MA|-34.8979|-54.9502
male|MV|MV-MLE|4.1752|73.5092
mali losinj|HR|HR-08|44.5306|14.4686
malindi|KE|KE-03|-3.218|40.1169
malmo|SE|SE-M|55.6059|13.0007
maltahoehe|NA|NA-HA|-24.8392|16.9859
malta|US|US-MT|48.3597|-107.8743
mamfe|CM|CM-SW|5.7513|9.3137
mammoth lakes|US|US-CA|37.6486|-118.9721
manado|ID|ID-SA|1.4822|124.8489
managua|NI|NI-MN|12.1328|-86.2504
manama|BH|BH-15|26.2279|50.5857
mananjary|MG|MG-F|-21.2303|48.3417
manassas|US|US-VA|38.751|-77.4753
manaus|BR|BR-AM|-3.1019|-60.025
manchester|GB|GB-ENG|53.481|-2.2374
manchester|US|US-NH|42.9956|-71.4548
manching|DE|DE-BY|48.7166|11.4939
mandalay|MM|MM-04|21.9747|96.0836
mandan|US|US-ND|46.8267|-100.8896
mandera|KE|KE-09|3.9373|41.8569
mangaluru|IN|IN-KA|12.9172|74.856
mango|TG|TG-S|10.3592|0.4708
manhattan|US|US-KS|39.1836|-96.5717
manicore|BR|BR-AM|-5.8092|-61.3003
maniitsoq|GL|GL-QA|65.4151|-52.8982
manila|PH|PH-00|14.6042|120.9822
manila|US|US-UT|40.988|-109.7226
manistee|US|US-MI|44.2445|-86.3243
manistique|US|US-MI|45.9578|-86.2462
manitowoc|US|US-WI|44.0886|-87.6576
manizales|CO|CO-CAL|5.0668|-75.5068
mankato|US|US-MN|44.1591|-94.0091
mannheim|DE|DE-BW|49.4891|8.4669
manning|US|US-SC|33.6952|-80.2109
manono|CD|CD-TA|-7.2986|27.3989
mansa|ZM|ZM-04|-11.1998|28.8943
mansfield|US|US-LA|32.0377|-93.7002
mansfield|US|US-OH|40.7584|-82.5154
manta|EC|EC-M|-0.9494|-80.7314
manteo|US|US-NC|35.9082|-75.6757
manzanillo|CU|CU-12|20.3424|-77.1193
manzanillo|MX|MX-COL|19.117|-104.3421
manzini|SZ|SZ-MA|-26.4988|31.38
maple lake|US|US-MN|45.2291|-94.0019
maputo|MZ|MZ-MPM|-25.9655|32.5832
mar del plata|AR|AR-B|-38.0004|-57.5562
maraba|BR|BR-PA|-5.3815|-49.1323
maracaibo|VE|VE-V|10.6423|-71.6109
maracay|VE|VE-D|10.2497|-67.5947
maradi|NE|NE-4|13.5|7.1017
maragheh|IR|IR-03|37.3921|46.2391
marana|US|US-AZ|32.4367|-111.2254
marathon|US|US-FL|24.7138|-81.0903
marco island|US|US-FL|25.9412|-81.7184
marcos juarez|AR|AR-X|-32.6978|-62.1067
marculesti|MD|MD-FR|47.869|28.2411
mardin|TR|TR-47|37.3131|40.7436
marfa|US|US-TX|30.3097|-104.0213
margate|ZA|ZA-NL|-30.8636|30.3705
marianna|US|US-FL|30.7744|-85.2269
maribor|SI|SI-160|46.5558|15.6459
marib|YE|YE-MA|15.4625|45.3258
maricopa|US|US-AZ|33.0581|-112.0476
mariental|NA|NA-HA|-24.627|17.9647
marietta|US|US-GA|33.9526|-84.5499
marignane|FR|FR-PAC|43.4173|5.2146
marigot|DM|DM-02|15.5374|-61.282
marilia|BR|BR-SP|-22.2139|-49.9458
marina di ginosa|IT|IT-75|40.4283|16.88
marina|US|US-CA|36.6844|-121.8022
maringa|BR|BR-PR|-23.4253|-51.9386
marion|US|US-AL|32.6324|-87.3192
marion|US|US-IL|37.7306|-88.9331
marion|US|US-IN|40.5584|-85.6591
marion|US|US-KY|37.3328|-88.0811
marion|US|US-OH|40.5887|-83.1285
mariupol|UA|UA-14|47.0951|37.5413
marksville|US|US-LA|31.128|-92.0662
maroochydore|AU|AU-QLD|-26.6601|153.0995
maroua|CM|CM-EN|10.591|14.3159
marrakesh|MA|MA-07|31.6342|-7.9999
marratxi|ES|ES-IB|39.6214|2.7253
marsa alam|EG|EG-BA|25.0631|34.8901
marsa matruh|EG|EG-MT|31.3529|27.2373
marsabit|KE|KE-10|2.3347|37.9909
marshalltown|US|US-IA|42.0494|-92.908
marshall|US|US-MI|42.2723|-84.9633
marshall|US|US-MN|44.4469|-95.7883
marshall|US|US-MO|39.1231|-93.1969
marshall|US|US-TX|32.5449|-94.3674
marshfield|US|US-MA|42.0918|-70.7056
marshfield|US|US-WI|44.6689|-90.1718
martinsburg|US|US-WV|39.4562|-77.9639
martinsville|US|US-VA|36.6915|-79.8725
mary esther|US|US-FL|30.4102|-86.6651
marysville|US|US-CA|39.1457|-121.5913
marysville|US|US-KS|39.8411|-96.6472
marysville|US|US-OH|40.2365|-83.3671
maryville|US|US-MO|40.3461|-94.8725
mary|TM|TM-M|37.5938|61.8303
marzy|FR|FR-BFC|46.9813|3.0935
masbate|PH|PH-MAS|12.3717|123.6249
maseru|LS|LS-A|-29.3167|27.4833
mashhad|IR|IR-09|36.2981|59.6057
masindi|UG|UG-W|1.6744|31.715
masirah|OM|OM-SH|20.6506|58.8728
masjed soleyman|IR|IR-06|31.9364|49.3039
mason city|US|US-IA|43.1536|-93.201
mason|US|US-MI|42.5792|-84.4436
massena|US|US-NY|44.9281|-74.8919
masset|CA|CA-BC|54.0114|-132.1471
masuda|JP|JP-32|34.6667|131.85
masvingo|ZW|ZW-MV|-20.0637|30.8277
matadi|CD|CD-BC|-5.8386|13.4631
matagami|CA|CA-QC|49.7633|-77.6274
matamoros|MX|MX-TAM|25.8797|-97.5042
matanzas|CU|CU-04|23.0439|-81.5828
mataram|ID|ID-NB|-8.5833|116.1167
matoury|GF|GF-CY|4.8492|-52.3235
matsudo|JP|JP-12|35.78|139.9014
matsumoto|JP|JP-20|36.2333|137.9667
matsuyama|JP|JP-38|33.8392|132.7657
matthew town|BS|BS-IN|20.9498|-73.6735
mattoon|US|US-IL|39.4831|-88.3728
maturin|VE|VE-N|9.7457|-63.1832
maun|BW|BW-NW|-19.9833|23.4167
maxton|US|US-NC|34.7352|-79.3489
mayaguez|PR|PR-U-A|18.2011|-67.1396
mayfield|US|US-KY|36.7417|-88.6367
mayo|CA|CA-YT|63.5927|-135.8998
mayumba|GA|GA-5|-3.432|10.6554
mazar i sharif|AF|AF-BAL|36.709|67.1109
mazatlan|MX|MX-SIN|23.2216|-106.4188
mbala|ZM|ZM-05|-8.8402|31.3659
mbandaka|CD|CD-EQ|0.0487|18.2603
mbanza congo|AO|AO-ZAI|-6.2667|14.2383
mbarara|UG|UG-W|-0.6047|30.6485
mbeya|TZ|TZ-14|-8.9|33.45
mbombela|ZA|ZA-MP|-25.4751|30.9694
mbuji mayi|CD|CD-KE|-6.136|23.5898
mcallen|US|US-TX|26.2034|-98.23
mccall|US|US-ID|44.911|-116.0987
mccomb|US|US-MS|31.2438|-90.4531
mccook|US|US-NE|40.2019|-100.6257
mcminnville|US|US-OR|45.2101|-123.1987
meadow lake|CA|CA-SK|54.1335|-108.4347
meadville|US|US-PA|41.6414|-80.1514
mecheria|DZ|DZ-45|33.5445|-0.2812
medellin|CO|CO-ANT|6.245|-75.5715
medford|US|US-OR|42.3265|-122.8756
medford|US|US-WI|45.1386|-90.3401
medicine hat|CA|CA-AB|50.0393|-110.6766
medina|SA|SA-03|24.4686|39.6142
meeker|US|US-CO|40.0375|-107.9131
mehamn|NO|NO-56|71.0414|27.8513
meiringen|CH|CH-BE|46.7271|8.1872
mekambo|GA|GA-6|1.0065|13.9594
mekele|ET|ET-TI|13.4967|39.4753
meknes|MA|MA-03|33.8935|-5.5473
melbourne|AU|AU-VIC|-37.814|144.9633
melbourne|US|US-AR|36.0595|-91.9085
melbourne|US|US-FL|28.0836|-80.6081
melilla|ES|ES-ML|35.2937|-2.9383
melo|UY|UY-CL|-32.3682|-54.1641
memmingen|DE|DE-BY|47.9837|10.1853
memphis|US|US-TN|35.1495|-90.049
menaka|ML|ML-7|15.9199|2.3961
mena|US|US-AR|34.5862|-94.2397
mendoza|AR|AR-M|-32.8895|-68.8458
mene grande|VE|VE-V|9.8464|-70.9266
menominee|US|US-MI|45.1078|-87.6143
menomonie|US|US-WI|44.8755|-91.9193
merauke|ID|ID-PS|-8.4996|140.4061
mercedes|UY|UY-RN|-33.2524|-58.0305
merced|US|US-CA|37.3022|-120.483
merida|MX|MX-YUC|20.967|-89.6232
merida|VE|VE-L|8.579|-71.1692
meriden|US|US-CT|41.5382|-72.807
meridian|US|US-MS|32.3643|-88.7037
merimbula|AU|AU-NSW|-36.889|149.9096
merlo|AR|AR-D|-32.3429|-65.014
merrill|US|US-WI|45.1805|-89.6835
merritt island|US|US-FL|28.359|-80.69
mersing|MY|MY-01|2.4312|103.8405
mesa|US|US-AZ|33.4223|-111.8226
mesquite|US|US-TX|32.7668|-96.5992
mestia|GE|GE-SZ|43.0438|42.7237
metlakatla|US|US-AK|55.1291|-131.577
metropolis|US|US-IL|37.1512|-88.732
metter|US|US-GA|32.3971|-82.0601
mexia|US|US-TX|31.6799|-96.4822
mexicali|MX|MX-BCN|32.6278|-115.4545
mexico city|MX|MX-DIF|19.4285|-99.1277
mexico city|MX|MX-MEX|19.4285|-99.1277
mexico|US|US-MO|39.1698|-91.8829
miami|US|US-FL|25.7743|-80.1937
miami|US|US-OK|36.8745|-94.8775
mianwali|PK|PK-PB|32.5776|71.5285
michigan city|US|US-IN|41.7075|-86.895
middelburg|ZA|ZA-MP|-25.7751|29.4648
middlebury|US|US-VT|44.0155|-73.1694
middlesboro|US|US-KY|36.6084|-83.7166
middleton|US|US-WI|43.0972|-89.5043
middletown|US|US-OH|39.5151|-84.3983
midland|US|US-MI|43.6156|-84.2472
midland|US|US-TX|31.9974|-102.0779
midrand|ZA|ZA-GT|-25.976|28.118
mihail kogalniceanu|RO|RO-TL|45.0333|28.7333
mikkeli|FI|FI-04|61.6886|27.2723
milbank|US|US-SD|45.2191|-96.6356
mildura|AU|AU-VIC|-34.1855|142.1625
miles city|US|US-MT|46.4083|-105.8406
milford|US|US-UT|38.3969|-113.0108
milledgeville|US|US-GA|33.0801|-83.2321
millen|US|US-GA|32.804|-81.9493
millersburg|US|US-OH|40.5545|-81.9179
miller|US|US-SD|44.5183|-98.9884
millington|US|US-TN|35.3415|-89.8973
millinocket|US|US-ME|45.6573|-68.7098
millville|US|US-NJ|39.4021|-75.0393
milton|US|US-FL|30.6324|-87.0397
milwaukee|US|US-WI|43.0389|-87.9065
minamidaito|JP|JP-47|25.8299|131.2323
minden|US|US-LA|32.6154|-93.2868
minden|US|US-NV|38.9541|-119.7657
mineola|US|US-TX|32.6632|-95.4883
mineral point|US|US-WI|42.86|-90.1798
mineral wells|US|US-TX|32.8085|-98.1128
mineralnyye vody|RU|RU-STA|44.2103|43.1353
minna|NG|NG-NI|9.6152|6.5478
minneapolis|US|US-MN|44.98|-93.2638
minot|US|US-ND|48.2325|-101.2963
minsk|BY|BY-MI|53.9002|27.5665
miri|MY|MY-13|4.3993|113.9916
mirny|RU|RU-SA|62.5353|113.9611
misawa|JP|JP-02|40.6868|141.3897
missoula|US|US-MT|46.8722|-113.994
mitchell|US|US-SD|43.7094|-98.0298
mitzic|GA|GA-9|0.7821|11.549
miyakojima|JP|JP-47|24.7902|125.3111
miyazaki|JP|JP-45|31.9167|131.4167
mo i rana|NO|NO-18|66.3128|14.1428
moab|US|US-UT|38.5733|-109.5498
moanda|GA|GA-2|-1.5665|13.1987
moa|CU|CU-11|20.6578|-74.9507
moberly|US|US-MO|39.4184|-92.4382
mobile|US|US-AL|30.6944|-88.043
mobridge|US|US-SD|45.5372|-100.4279
mocamedes|AO|AO-NAM|-15.1961|12.1522
mocimboa da praia|MZ|MZ-P|-11.3517|40.3516
modesto|US|US-CA|37.6391|-120.9969
mogadishu|SO|SO-BN|2.0371|45.3438
mogilev|BY|BY-MA|53.9088|30.3404
moissy cramayel|FR|FR-IDF|48.6261|2.6013
mojave|US|US-CA|35.0525|-118.174
moline|US|US-IL|41.5067|-90.5151
mombasa|KE|KE-01|-4.0547|39.6636
monastir|TN|TN-52|35.778|10.8262
monbetsu|JP|JP-01|44.3525|143.3525
monchengladbach|DE|DE-NW|51.1854|6.4417
moncks corner|US|US-SC|33.1963|-80.0143
monclova|MX|MX-COA|26.9069|-101.4206
moncton|CA|CA-NB|46.0945|-64.7965
mongu|ZM|ZM-01|-15.2483|23.1274
monkey bay|MW|MW-MG|-14.0824|34.9165
monroe|US|US-GA|33.7948|-83.7132
monroe|US|US-LA|32.5093|-92.1193
monroe|US|US-MI|41.9164|-83.3977
monroe|US|US-NC|34.9854|-80.5495
monroe|US|US-WI|42.6011|-89.6385
monrovia|LR|LR-MG|6.3005|-10.7969
mont de marsan|FR|FR-NAQ|43.8902|-0.4971
mont joli|CA|CA-QC|48.5839|-68.1921
montague|US|US-CA|41.7282|-122.5278
montauban|FR|FR-OCC|44.0176|1.3542
montauk|US|US-NY|41.0359|-71.9545
monte caseros|AR|AR-W|-30.2518|-57.6354
montego bay|JM|JM-08|18.4712|-77.9188
montelimar|FR|FR-ARA|44.5547|4.7547
monterey|US|US-CA|36.6002|-121.8947
monteria|CO|CO-COR|8.7508|-75.8782
monterrey|MX|MX-NLE|25.6843|-100.3172
montes claros|BR|BR-MG|-16.735|-43.8617
montevideo|US|US-MN|44.948|-95.717
montevideo|UY|UY-MO|-34.9033|-56.1882
montgomery|US|US-AL|32.3668|-86.3
montgomery|US|US-NY|41.5276|-74.2368
monticello|US|US-AR|33.629|-91.791
monticello|US|US-IA|42.2383|-91.1871
monticello|US|US-IN|40.7453|-86.7647
monticello|US|US-KY|36.8298|-84.8491
monticello|US|US-NY|41.6557|-74.6893
montichiari|IT|IT-25|45.4132|10.398
montijo|PT|PT-15|38.7068|-8.9739
montreal|CA|CA-QC|45.5088|-73.5878
montrose|US|US-CO|38.4783|-107.8762
moorhead|US|US-MN|46.8739|-96.7695
moose jaw|CA|CA-SK|50.4001|-105.5344
moose lake|US|US-MN|46.4541|-92.7619
moosonee|CA|CA-ON|51.2793|-80.6345
mora|SE|SE-W|61.007|14.5432
mora|US|US-MN|45.8769|-93.2938
moree|AU|AU-NSW|-29.4628|149.8416
morehead|US|US-KY|38.184|-83.4327
morelia|MX|MX-MIC|19.7008|-101.1844
morganton|US|US-NC|35.7454|-81.6848
morgantown|US|US-WV|39.6295|-79.9559
moriarty|US|US-NM|34.99|-106.0492
morogoro|TZ|TZ-16|-6.821|37.6612
morombe|MG|MG-U|-21.745|43.3606
morondava|MG|MG-U|-20.2918|44.2761
moroni|KM|KM-G|-11.7022|43.2551
moron|AR|AR-B|-34.6512|-58.622
moron|ES|ES-AN|37.1208|-5.454
moroto|UG|UG-N|2.5345|34.6666
morristown|US|US-NJ|40.7968|-74.4815
morristown|US|US-TN|36.214|-83.2949
morrisville|US|US-VT|44.5617|-72.5984
morris|US|US-IL|41.3573|-88.4212
morris|US|US-MN|45.5861|-95.9139
moscow|RU|RU-MOS|55.752|37.6178
moscow|RU|RU-MOW|55.752|37.6178
moses lake|US|US-WA|47.1301|-119.2781
moshi|TZ|TZ-09|-3.35|37.3333
mosinee|US|US-WI|44.793|-89.7032
mosjoen|NO|NO-18|65.836|13.1908
mosnov|CZ|CZ-MO|49.689|18.1325
mossel bay|ZA|ZA-WC|-34.1831|22.1461
mossoro|BR|BR-RN|-5.1875|-37.3442
mostar|BA|BA-BIH|43.3433|17.8081
mosul|IQ|IQ-NI|36.335|43.1189
mouila|GA|GA-4|-1.8685|11.0559
moultrie|US|US-GA|31.1799|-83.7891
moundou|TD|TD-LO|8.5744|16.0772
mount airy|US|US-NC|36.4993|-80.6073
mount carmel|US|US-IL|38.4109|-87.7614
mount clemens|US|US-MI|42.5973|-82.878
mount gambier|AU|AU-SA|-37.8318|140.7792
mount hagen|PG|PG-WHM|-5.8575|144.2306
mount isa|AU|AU-QLD|-20.7252|139.4973
mount pleasant|US|US-IA|40.9636|-91.5579
mount pleasant|US|US-MI|43.5978|-84.7675
mount pleasant|US|US-SC|32.7941|-79.8626
mount pleasant|US|US-TX|33.1568|-94.9683
mount pocono|US|US-PA|41.122|-75.3646
mount sterling|US|US-IL|39.9873|-90.7635
mount sterling|US|US-KY|38.0565|-83.9433
mount vernon|US|US-IL|38.3173|-88.9031
mount vernon|US|US-OH|40.3934|-82.4857
mountain home|US|US-AR|36.3353|-92.3852
mountain home|US|US-ID|43.133|-115.6912
mountain view|US|US-CA|37.3861|-122.0838
mountain village|US|US-AK|62.0856|-163.7294
mouyondzi|CG|CG-11|-3.9944|13.9272
moyale|KE|KE-10|3.5266|39.0561
mpanda|TZ|TZ-20|-6.3438|31.0695
mpika|ZM|ZM-10|-11.8343|31.4529
mthatha|ZA|ZA-EC|-31.5889|28.7844
mtwara|TZ|TZ-17|-10.2667|40.1833
muanda|CD|CD-BC|-5.9275|12.3715
muan|KR|KR-46|34.9901|126.479
mudgee|AU|AU-NSW|-32.5943|149.5871
mukalla|YE|YE-HD|14.5425|49.1242
mullins|US|US-SC|34.2057|-79.2545
multan|PK|PK-PB|30.1968|71.4782
mumbai|IN|IN-MM|19.0728|72.8826
muncie|US|US-IN|40.1934|-85.3864
munda|SB|SB-WE|-8.328|157.2665
munich|DE|DE-BY|48.1374|11.5755
murfreesboro|US|US-TN|35.8456|-86.3903
murmansk|RU|RU-MUR|68.9678|33.0992
murphysboro|US|US-IL|37.7645|-89.3351
murray|US|US-KY|36.6103|-88.3148
murrieta|US|US-CA|33.5539|-117.2139
murska sobota|SI|SI-080|46.6626|16.1664
muscatine|US|US-IA|41.4245|-91.0432
muscle shoals|US|US-AL|34.7448|-87.6675
muskegon|US|US-MI|43.2342|-86.2484
muskogee|US|US-OK|35.7479|-95.3697
musoma|TZ|TZ-13|-1.5|33.8
mus|TR|TR-49|38.7316|41.4848
mutoko|ZW|ZW-ME|-17.397|32.2268
mutsu|JP|JP-02|41.2894|141.2169
mwanza|TZ|TZ-18|-2.5167|32.9
mwinilunga|ZM|ZM-06|-11.7358|24.4293
mykolaiv|UA|UA-48|46.9763|31.993
mykonos|GR|GR-L|37.4453|25.3287
myrtle beach|US|US-SC|33.6891|-78.8867
mysore|IN|IN-KA|12.2979|76.6393
mytilene|GR|GR-K|39.1077|26.5553
mzimba|MW|MW-MZ|-11.9|33.6
mzuzu|MW|MW-MZ|-11.4656|34.0207
nabire|ID|ID-PT|-3.3599|135.5007
nacala|MZ|MZ-N|-14.5626|40.6854
nachingwea|TZ|TZ-12|-10.3725|38.7625
nacogdoches|US|US-TX|31.6035|-94.6555
nadi|FJ|FJ-W|-17.8031|177.4162
nadym|RU|RU-YAN|65.5333|72.5167
nagasaki|JP|JP-42|32.75|129.8833
naga|PH|PH-CAS|13.6192|123.1814
nagpur|IN|IN-MM|21.1463|79.0849
naha|JP|JP-47|26.213|127.6785
nain|CA|CA-NL|56.5419|-61.6955
nairobi|KE|KE-47|-1.2833|36.8167
najaf|IQ|IQ-NA|32.0259|44.3463
najran|SA|SA-10|17.4933|44.1277
nakashibetsu|JP|JP-01|43.5485|144.9718
nakhchivan|AZ|AZ-NX|39.2089|45.4122
nakhon phanom|TH|TH-48|17.4108|104.7786
nakhon ratchasima|TH|TH-30|14.9707|102.102
nakhon si thammarat|TH|TH-80|8.4333|99.9667
nakuru|KE|KE-32|-0.3072|36.0722
nalchik|RU|RU-KB|43.4981|43.6189
namangan|UZ|UZ-NG|40.9983|71.6726
namlea|ID|ID-MA|-3.2619|127.0929
nampa|US|US-ID|43.5407|-116.5635
nampula|MZ|MZ-N|-15.1165|39.2666
namsos|NO|NO-50|64.4662|11.4957
nanaimo|CA|CA-BC|49.1664|-123.94
nanchang|CN|CN-36|28.684|115.8531
nanjing|CN|CN-32|32.0617|118.7778
nankoku|JP|JP-39|33.5694|133.6494
nanning|CN|CN-45|22.8167|108.3167
nantes|FR|FR-PDL|47.2173|-1.5534
nantong|CN|CN-32|32.0898|121.0736
nantucket|US|US-MA|41.2835|-70.0995
nanyuki|KE|KE-31|0.0062|37.074
napa|US|US-CA|38.2971|-122.2855
naples|US|US-FL|26.1423|-81.796
napoli|IT|IT-72|40.8522|14.2681
narita|JP|JP-12|35.7833|140.3167
narok|KE|KE-33|-1.0808|35.8711
narrabri|AU|AU-NSW|-30.3249|149.7827
narrandera|AU|AU-NSW|-34.7475|146.551
nashik|IN|IN-MM|19.9973|73.791
nashua|US|US-NH|42.7654|-71.4676
nashville|US|US-TN|36.1659|-86.7844
nasiriyah|IQ|IQ-DQ|31.058|46.2573
nassau|BS|BS-NP|25.0582|-77.3431
natal|BR|BR-RN|-5.795|-35.2094
natchez|US|US-MS|31.5602|-91.4033
natchitoches|US|US-LA|31.7607|-93.0863
natitingou|BJ|BJ-AK|10.3042|1.3796
natori|JP|JP-04|38.1667|140.8833
navasota|US|US-TX|30.388|-96.0877
navegantes|BR|BR-SC|-26.8989|-48.6542
navi mumbai|IN|IN-MM|19.0368|73.0158
navoi|UZ|UZ-NW|40.0844|65.3792
navrongo|GH|GH-UE|10.8947|-1.0908
naxos|GR|GR-L|37.1056|25.3764
naypyitaw|MM|MM-04|19.745|96.1297
nazca|PE|PE-ICA|-14.831|-74.9389
ndele|CF|CF-BB|8.4109|20.6473
ndjamena|TD|TD-ND|12.1067|15.0444
ndola|ZM|ZM-08|-12.9587|28.6366
nea anchialos|GR|GR-E|39.2802|22.8182
nebraska city|US|US-NE|40.6767|-95.8592
needles|US|US-CA|34.8481|-114.6141
neiva|CO|CO-HUI|2.93|-75.2797
nelspruit|ZA|ZA-MP|-25.4751|30.9694
nema|MR|MR-01|16.617|-7.2565
neosho|US|US-MO|36.869|-94.368
nephi|US|US-UT|39.7102|-111.8363
neryungri|RU|RU-SA|56.6584|124.725
neuburg an der donau|DE|DE-BY|48.7322|11.1871
neuquen|AR|AR-Q|-38.9508|-68.0592
nevada|US|US-MO|37.8392|-94.3547
nevsehir|TR|TR-50|38.625|34.7122
new bedford|US|US-MA|41.6353|-70.927
new bern|US|US-NC|35.1085|-77.0441
new braunfels|US|US-TX|29.703|-98.1244
new cairo|EG|EG-C|30.03|31.47
new castle|US|US-IN|39.9289|-85.3702
new castle|US|US-PA|41.0037|-80.347
new century|US|US-KS|38.8225|-94.8997
new delhi|IN|IN-DL|28.6214|77.2148
new haven|US|US-CT|41.3082|-72.9282
new iberia|US|US-LA|30.0035|-91.8187
new lisbon|US|US-WI|43.8791|-90.1654
new market|US|US-VA|38.6479|-78.6714
new orleans|US|US-LA|29.9547|-90.0751
new philadelphia|US|US-OH|40.4898|-81.4457
new plymouth|NZ|NZ-TKI|-39.0667|174.0833
new richmond|US|US-WI|45.123|-92.5366
new roads|US|US-LA|30.7016|-91.4362
new smyrna beach|US|US-FL|29.0258|-80.927
new stuyahok|US|US-AK|59.4528|-157.3119
new ulm|US|US-MN|44.3125|-94.4605
new york|US|US-NY|40.7143|-74.006
newark|US|US-NJ|40.7357|-74.1724
newark|US|US-OH|40.0581|-82.4013
newberry|US|US-MI|46.355|-85.5096
newberry|US|US-SC|34.2746|-81.6187
newburgh|US|US-NY|41.5034|-74.0104
newcastle upon tyne|GB|GB-ENG|54.9733|-1.614
newcastle|US|US-WY|43.8547|-104.2049
newcastle|ZA|ZA-NL|-27.758|29.9318
newman|AU|AU-WA|-23.3564|119.7355
newnan|US|US-GA|33.3807|-84.7997
newport news|US|US-VA|36.9804|-76.4297
newport|US|US-AR|35.6048|-91.2818
newport|US|US-OR|44.6368|-124.0534
newport|US|US-RI|41.4901|-71.3128
newport|US|US-VT|44.9364|-72.2051
newquay|GB|GB-ENG|50.4156|-5.0732
newton|US|US-IA|41.6997|-93.048
newton|US|US-KS|38.0467|-97.345
ngaoundere|CM|CM-AD|7.3277|13.5847
ngiva|AO|AO-CNN|-17.0667|15.7333
nhlangano|SZ|SZ-SH|-27.1122|31.1983
nhulunbuy|AU|AU-NT|-12.1816|136.7784
niagara falls|US|US-NY|43.0945|-79.0567
niagara on the lake|CA|CA-ON|43.2566|-79.0853
niamey|NE|NE-8|13.5137|2.1098
niamtougou|TG|TG-K|9.7681|1.1053
nice|FR|FR-PAC|43.7031|7.2661
niederstetten|DE|DE-BW|49.4|9.9194
niigata|JP|JP-15|37.9226|139.0413
nimes|FR|FR-OCC|43.8367|4.3579
ningbo|CN|CN-33|29.8782|121.5495
nioro du sahel|ML|ML-1|15.2307|-9.5936
nipawin|CA|CA-SK|53.3668|-104.0009
nis|RS|RS-20|43.3247|21.9033
nitra|SK|SK-NJ|48.3076|18.0845
nizhnekamsk|RU|RU-TA|55.6379|51.815
nizhneudinsk|RU|RU-IRK|54.9073|99.034
nizhnevartovsk|RU|RU-KHM|60.9344|76.5531
nizhny novgorod|RU|RU-NIZ|56.3287|44.002
noatak|US|US-AK|67.5711|-162.9653
nobitz|DE|DE-TH|50.9762|12.4861
nogales|MX|MX-SON|31.3086|-110.9422
nogales|US|US-AZ|31.3404|-110.9342
nome|US|US-AK|64.5011|-165.4064
noorvik|US|US-AK|66.8383|-161.0328
norfolk|US|US-NE|42.0283|-97.417
norfolk|US|US-VA|36.8468|-76.2852
norilsk|RU|RU-KYA|69.3535|88.2027
norman wells|CA|CA-NT|65.282|-126.8329
normanton|AU|AU-QLD|-17.6718|141.0772
norman|US|US-OK|35.2226|-97.4395
norrkoping|SE|SE-E|58.5942|16.1826
norsup|VU|VU-MAP|-16.0654|167.3971
north adams|US|US-MA|42.7009|-73.1087
north battleford|CA|CA-SK|52.7797|-108.2967
north bay|CA|CA-ON|46.3168|-79.4663
north bend|US|US-OR|43.4065|-124.2243
north kingstown|US|US-RI|41.5501|-71.4662
north little rock|US|US-AR|34.7695|-92.2671
north myrtle beach|US|US-SC|33.816|-78.68
north platte|US|US-NE|41.1239|-100.7654
north springfield|US|US-VT|43.3329|-72.5254
north wilkesboro|US|US-NC|36.1585|-81.1476
northallerton|GB|GB-ENG|54.339|-1.4324
northolt|GB|GB-ENG|51.5486|-0.3678
north|US|US-SC|33.6157|-81.102
norton|US|US-KS|39.8339|-99.8915
norvenich|DE|DE-NW|50.806|6.6395
norway house|CA|CA-MB|53.9821|-97.8326
norwich|GB|GB-ENG|52.6278|1.2983
norwich|US|US-NY|42.5312|-75.5235
norwood|US|US-MA|42.1945|-71.1995
nossa senhora do carmo|MO|MO-CAR|22.1558|113.5569
notodden|NO|NO-40|59.5594|9.2585
nottingham|GB|GB-ENG|52.9536|-1.1505
nouadhibou|MR|MR-08|20.9419|-17.0384
nouakchott|MR|MR-NKC|18.0858|-15.9785
noumea|NC|NC-03|-22.2741|166.4488
novato|US|US-CA|38.1074|-122.5697
novokuznetsk|RU|RU-KEM|53.7575|87.136
novosibirsk|RU|RU-NVS|55.0226|82.9317
novy urengoy|RU|RU-YAN|66.0833|76.6333
nowra hill|AU|AU-NSW|-34.9284|150.5724
nowshahr|IR|IR-02|36.6485|51.4962
nowy dwor mazowiecki|PL|PL-MZ|52.4302|20.7165
nucla|US|US-CO|38.2694|-108.5479
nueva gerona|CU|CU-99|21.8876|-82.8066
nuevo laredo|MX|MX-TAM|27.4763|-99.5164
nukualofa|TO|TO-04|-21.1368|-175.2011
nukus|UZ|UZ-QR|42.4586|59.6058
nunapitchuk|US|US-AK|60.8969|-162.4594
nuremberg|DE|DE-BY|49.4542|11.0775
nuuk|GL|GL-SE|64.1835|-51.7216
nyala|SD|SD-11|12.0489|24.8807
nyeri|KE|KE-19|-0.4201|36.9476
nyiregyhaza|HU|HU-SZ|47.9554|21.7167
nykoping|SE|SE-D|58.753|17.0079
nyland|SE|SE-Y|63.0062|17.7594
nzerekore|GN|GN-N|7.7562|-8.8179
oak harbor|US|US-WA|48.2932|-122.6432
oakdale|US|US-LA|30.816|-92.6604
oakes|US|US-ND|46.1386|-98.0904
oakland|US|US-CA|37.8044|-122.2708
oakley|US|US-KS|39.1333|-100.8638
oaxaca|MX|MX-OAX|17.0603|-96.7254
oberlin|US|US-KS|39.8183|-100.5282
obihiro|JP|JP-01|42.9172|143.2044
obo|CF|CF-HM|5.3959|26.4921
ocala|US|US-FL|29.1872|-82.1401
ocean city|US|US-MD|38.3365|-75.0849
oceano|US|US-CA|35.0989|-120.6124
oceanside|US|US-CA|33.1959|-117.3795
oconto|US|US-WI|44.8872|-87.8645
ocumare del tuy|VE|VE-M|10.1182|-66.7751
odense|DK|DK-83|55.3959|10.3883
odesa|UA|UA-51|46.4857|30.7438
odessa|US|US-TX|31.8457|-102.3676
odienne|CI|CI-DN|9.5051|-7.5643
oelwein|US|US-IA|42.6733|-91.9135
ogallala|US|US-NE|41.1281|-101.7196
ogasawara|JP|JP-13|27.0969|142.2038
ogdensburg|US|US-NY|44.6942|-75.4863
ogden|US|US-UT|41.223|-111.9738
ohrid|MK|MK-003|41.117|20.8017
oiapoque|BR|BR-AP|3.8431|-51.835
oita|JP|JP-44|33.2333|131.6
ojika|JP|JP-42|33.1833|129.0667
okahao|NA|NA-OS|-17.8876|15.0668
okayama|JP|JP-33|34.65|133.9333
okeechobee|US|US-FL|27.2439|-80.8298
okha|RU|RU-SAK|53.5949|142.9528
okinawa|JP|JP-47|26.3358|127.8014
okinoshima|JP|JP-32|36.2|133.3051
oklahoma city|US|US-OK|35.4676|-97.5164
okmulgee|US|US-OK|35.6234|-95.9605
olathe|US|US-KS|38.8814|-94.8191
olbia|IT|IT-88|40.9234|9.498
old town|US|US-ME|44.9342|-68.6453
olean|US|US-NY|42.0776|-78.4297
olive branch|US|US-MS|34.9618|-89.8295
olivia|US|US-MN|44.7764|-94.9897
olongapo|PH|PH-ZMB|14.8292|120.2828
olympia|US|US-WA|47.0449|-122.9017
omaha|US|US-NE|41.2563|-95.9404
omak|US|US-WA|48.411|-119.5275
omaruru|NA|NA-ER|-21.424|15.9461
omidiyeh|IR|IR-06|30.7628|49.7023
omitama|JP|JP-08|36.2545|140.3796
omsk|RU|RU-OMS|54.9924|73.3686
ondangwa|NA|NA-ON|-17.9082|15.9804
oneida|US|US-TN|36.4981|-84.5127
oneill|US|US-NE|42.4578|-98.6476
ontario|US|US-CA|34.0633|-117.6509
ontario|US|US-OR|44.0266|-116.9629
oost vlieland|NL|NL-FR|53.297|5.0743
oostende|BE|BE-VWV|51.2155|2.927
opelousas|US|US-LA|30.5335|-92.0815
opuwa|NA|NA-KU|-18.0607|13.84
oradea|RO|RO-BH|47.0458|21.9183
orange grove|US|US-TX|27.9567|-97.9369
orangeburg|US|US-SC|33.4918|-80.8556
orange|FR|FR-PAC|44.1381|4.8103
orange|US|US-MA|42.5904|-72.3098
orange|US|US-TX|30.093|-93.7365
orange|US|US-VA|38.2454|-78.1108
oranjemund|NA|NA-KA|-28.5515|16.4273
oranjestad|AW|AW-U-A|12.524|-70.027
oranjestad|BQ|BQ-SE|17.483|-62.9864
oran|AR|AR-A|-23.137|-64.3243
ordos|CN|CN-15|39.6086|109.7816
ordu|TR|TR-52|40.9778|37.8905
ord|US|US-NE|41.6033|-98.9262
orebro|SE|SE-T|59.2741|15.2066
orenburg|RU|RU-ORE|51.7671|55.0988
orio al serio|IT|IT-25|45.6749|9.6908
orlando|US|US-FL|28.5383|-81.3792
ormond beach|US|US-FL|29.2858|-81.0559
ornskoldsvik|SE|SE-Y|63.2909|18.7153
oromocto|CA|CA-NB|45.8351|-66.4792
oroville|US|US-CA|39.5139|-121.5578
orsha|BY|BY-VI|54.5136|30.4037
orsk|RU|RU-ORE|51.2321|58.488
orsta|NO|NO-15|62.1998|6.129
ortonville|US|US-MN|45.3047|-96.4448
oruro|BO|BO-O|-17.9715|-67.0932
osaka|JP|JP-27|34.6938|135.5011
osceola|US|US-IA|41.0339|-93.7655
osceola|US|US-WI|45.3205|-92.7049
oscoda|US|US-MI|44.4203|-83.3308
oshakati|NA|NA-ON|-17.7883|15.7044
oshawa|CA|CA-ON|43.9001|-78.8496
oshkosh|US|US-WI|44.0247|-88.5426
oshogbo|NG|NG-OS|7.771|4.557
osh|KG|KG-O|40.5283|72.7985
osijek|HR|HR-14|45.5507|18.6942
oslo|NO|NO-31|59.9127|10.7461
oslo|NO|NO-32|59.9127|10.7461
osorno|CL|CL-LL|-40.574|-73.1335
ostersund|SE|SE-Z|63.1792|14.6357
otepa|PF|PF-U-A|-18.1062|-140.9059
otjiwarongo|NA|NA-OD|-20.4637|16.6477
otopeni|RO|RO-IF|44.55|26.0667
ottawa|CA|CA-ON|45.4112|-75.6981
ottawa|US|US-KS|38.6156|-95.2678
ottawa|US|US-OH|41.0192|-84.0472
ottumwa|US|US-IA|41.02|-92.4113
ouagadougou|BF|BF-KAD|12.3657|-1.5339
ouahigouya|BF|BF-YAT|13.5769|-2.4179
ouani|KM|KM-A|-12.1355|44.4249
ouargla|DZ|DZ-30|31.9493|5.325
ouarzazate|MA|MA-08|30.9189|-6.8934
oudtshoorn|ZA|ZA-WC|-33.6005|22.1996
oulad yaich|MA|MA-05|32.435|-6.3245
ouro sogui|SN|SN-MT|15.6059|-13.3223
outjo|NA|NA-KU|-20.1069|16.1542
ouvea|NC|NC-01|-20.6528|166.5364
ovar|PT|PT-01|40.8586|-8.6251
owatonna|US|US-MN|44.0839|-93.226
owensboro|US|US-KY|37.7742|-87.1133
owerri|NG|NG-IM|5.4836|7.0333
owosso|US|US-MI|42.9978|-84.1766
owyhee|US|US-NV|41.9477|-116.0987
oxford|US|US-CT|41.434|-73.1168
oxford|US|US-MS|34.3665|-89.5192
oxford|US|US-NC|36.3107|-78.5908
oxford|US|US-OH|39.507|-84.7452
oxnard|US|US-CA|34.1975|-119.177
oyem|GA|GA-9|1.5995|11.5793
oyo|CG|CG-14|-1.165|15.97
ozona|US|US-TX|30.7102|-101.2007
ozora|JP|JP-01|43.913|144.1685
paamiut|GL|GL-SE|61.994|-49.6678
padang|ID|ID-SB|-0.9492|100.3543
padova|IT|IT-34|45.408|11.8859
paducah|US|US-KY|37.0834|-88.6
pagadian|PH|PH-ZAS|7.8257|123.437
page|US|US-AZ|36.9147|-111.4558
pago pago|AS|AS-WT|-14.2781|-170.7025
pagosa springs|US|US-CO|37.2695|-107.0098
pajala|SE|SE-BD|67.2128|23.3661
pakse|LA|LA-CH|15.1202|105.799
palacios|US|US-TX|28.7081|-96.2175
palanga|LT|LT-KL|55.9175|21.0686
palatka|US|US-FL|29.6486|-81.6376
pala|TD|TD-MO|9.3646|14.9073
palembang|ID|ID-SS|-2.9167|104.7458
palena|CL|CL-LL|-43.6188|-71.8043
palenque|MX|MX-CHP|17.5091|-91.9812
palermo|IT|IT-82|38.1166|13.3636
palestine|US|US-TX|31.7621|-95.6308
palm coast|US|US-FL|29.585|-81.2078
palm springs|US|US-CA|33.8303|-116.5453
palma de mallorca|ES|ES-IB|39.5694|2.6502
palmas|BR|BR-TO|-10.1674|-48.3277
palmdale|US|US-CA|34.5794|-118.1165
palmer|US|US-AK|61.5994|-149.1146
palo alto|US|US-CA|37.4419|-122.143
pampa|US|US-TX|35.5362|-100.9599
pamplona|ES|ES-NC|42.8169|-1.6432
panama city beach|US|US-FL|30.1766|-85.8055
panama city|PA|PA-10|8.9936|-79.5197
panama city|US|US-FL|30.1595|-85.6598
pangnirtung|CA|CA-NU|66.1464|-65.7
panjgur|PK|PK-BA|26.9719|64.0946
pantelleria|IT|IT-82|36.8284|11.9461
papa|HU|HU-VE|47.33|17.4674
papeete|PF|PF-U-A|-17.5347|-149.5684
paphos|CY|CY-06|34.7768|32.4245
paraburdoo|AU|AU-WA|-23.2042|117.6697
parakou|BJ|BJ-BO|9.3372|2.6303
paramaribo|SR|SR-PM|5.8664|-55.1668
paramaribo|SR|SR-PR|5.8664|-55.1668
parana|AR|AR-E|-31.7327|-60.529
parauapebas|BR|BR-PA|-6.0675|-49.9022
pardubice|CZ|CZ-PA|50.0408|15.7766
paris|FR|FR-IDF|48.8534|2.3488
paris|US|US-ID|42.2272|-111.401
paris|US|US-IL|39.6112|-87.6961
paris|US|US-TN|36.302|-88.3267
paris|US|US-TX|33.6609|-95.5555
park rapids|US|US-MN|46.9222|-95.0586
parkersburg|US|US-WV|39.2667|-81.5615
parma|IT|IT-45|44.7993|10.3262
parnaiba|BR|BR-PI|-2.9047|-41.7767
parnu|EE|EE-67|58.3859|24.4971
paros|GR|GR-L|37.0833|25.15
paro|BT|BT-11|27.4305|89.4133
parsabad|IR|IR-24|39.6482|47.9174
parsons|US|US-KS|37.3403|-95.2611
pascagoula|US|US-MS|30.3658|-88.5561
pasco|US|US-WA|46.2396|-119.1006
paso de los indios|AR|AR-U|-43.8644|-69.0466
paso de los libres|AR|AR-W|-29.7125|-57.0877
paso robles|US|US-CA|35.6266|-120.691
passo fundo|BR|BR-RS|-28.2628|-52.4067
patna|IN|IN-BR|25.5941|85.1356
patras|GR|GR-G|38.2462|21.7351
patterson|US|US-LA|29.6933|-91.302
paulo afonso|BR|BR-BA|-9.4061|-38.2147
pauls valley|US|US-OK|34.7401|-97.2222
pavlodar|KZ|KZ-PAV|52.276|76.9688
pawtucket|US|US-RI|41.8787|-71.3826
paya lebar|SG|SG-04|1.3539|103.8906
payerne|CH|CH-FR|46.8219|6.9382
paynesville|US|US-MN|45.3805|-94.7119
paysandu|UY|UY-PA|-32.3171|-58.0807
payson|US|US-AZ|34.2309|-111.3251
peace river|CA|CA-AB|56.2372|-117.2918
peachtree city|US|US-GA|33.3968|-84.5958
pecos|US|US-TX|31.4229|-103.4932
pecs|HU|HU-BA|46.0762|18.2281
pedro juan caballero|PY|PY-13|-22.5492|-55.7387
pehuajo|AR|AR-B|-35.8108|-61.899
pekanbaru|ID|ID-RI|0.5167|101.4417
pell city|US|US-AL|33.5862|-86.2861
pella|US|US-IA|41.4081|-92.9163
pellston|US|US-MI|45.5528|-84.7854
pelotas|BR|BR-RS|-31.77|-52.341
pemba|MZ|MZ-P|-12.9739|40.5178
penang|MY|MY-07|5.4112|100.3354
pendik|TR|TR-34|40.8775|29.2725
pendleton|US|US-OR|45.6721|-118.7886
penn yan|US|US-NY|42.6609|-77.0539
penrose|US|US-CO|38.425|-105.0228
pensacola|US|US-FL|30.4213|-87.2169
penticton|CA|CA-BC|49.4806|-119.5858
penzance|GB|GB-ENG|50.1186|-5.5371
penza|RU|RU-PNZ|53.1957|45.0108
peoria|US|US-IL|40.6937|-89.589
perdasdefogu|IT|IT-88|39.6796|9.4408
pereira|CO|CO-RIS|4.8143|-75.6949
perito moreno|AR|AR-Z|-46.5905|-70.9257
perkasie|US|US-PA|40.3721|-75.2927
perm|RU|RU-PER|58.0105|56.2502
perryton|US|US-TX|36.4|-100.8026
perryville|US|US-MO|37.7242|-89.8612
perry|US|US-FL|30.1177|-83.5827
perry|US|US-GA|32.4582|-83.7316
perry|US|US-IA|41.8386|-94.1072
perth|AU|AU-WA|-31.9522|115.8614
perth|GB|GB-SCT|56.3952|-3.4314
perugia|IT|IT-55|43.1122|12.3888
peru|US|US-IL|41.3275|-89.129
peru|US|US-IN|40.7537|-86.0689
pescara|IT|IT-65|42.4584|14.2028
peshawar|PK|PK-KP|34.008|71.5785
petauke|ZM|ZM-03|-14.2412|31.3198
petawawa|CA|CA-ON|45.8945|-77.2801
peterborough|CA|CA-ON|44.3001|-78.3162
peterborough|GB|GB-ENG|52.5736|-0.2478
petersburg|US|US-AK|56.8125|-132.9556
petersburg|US|US-VA|37.2279|-77.4019
petrolina|BR|BR-PE|-9.3986|-40.5008
petropavlovsk kamchatsky|RU|RU-KAM|53.0639|158.6275
petropavl|KZ|KZ-SEV|54.8734|69.1507
petrozavodsk|RU|RU-KR|61.7849|34.3469
pflugerville|US|US-TX|30.4394|-97.62
phalaborwa|ZA|ZA-LP|-23.943|31.1411
philadelphia|US|US-PA|39.9524|-75.1636
philipsburg|US|US-PA|40.8965|-78.2206
philip|US|US-SD|44.0394|-101.6651
phillipsburg|US|US-KS|39.7561|-99.324
phillips|US|US-WI|45.6966|-90.4004
phitsanulok|TH|TH-65|16.8248|100.2586
phnom penh|KH|KH-12|11.5625|104.916
phnom penh|KH|KH-8|11.5625|104.916
phoenix|US|US-AZ|33.4484|-112.074
phuket|TH|TH-83|7.8906|98.3981
picayune|US|US-MS|30.5256|-89.6779
pickens|US|US-SC|34.8835|-82.7074
piedras negras|MX|MX-COA|28.7001|-100.5235
pierce city|US|US-MO|36.9459|-94.0002
pierre|US|US-SD|44.3683|-100.351
piestany|SK|SK-TA|48.5948|17.8259
pietermaritzburg|ZA|ZA-NL|-29.6168|30.3928
pigue|AR|AR-B|-37.6025|-62.4084
pikeville|US|US-KY|37.4793|-82.5188
pikeville|US|US-NC|35.4971|-77.9819
pilar|AR|AR-X|-31.6813|-63.8824
pilar|PY|PY-12|-26.8587|-58.3064
pincher creek|CA|CA-AB|49.4833|-113.9519
pine bluff|US|US-AR|34.2284|-92.0032
pine mountain|US|US-GA|32.8648|-84.8541
pine ridge|US|US-SD|43.0255|-102.5563
pine river|US|US-MN|46.718|-94.4042
pinedale|US|US-WY|42.8666|-109.861
pinellas park|US|US-FL|27.8428|-82.6995
pineville|US|US-WV|37.5832|-81.537
pingtung|TW|TW-PIF|22.6714|120.4881
pipestone|US|US-MN|44.0005|-96.3175
pirassununga|BR|BR-SP|-21.9961|-47.4258
pisa|IT|IT-52|43.7085|10.4036
pisco|PE|PE-ICA|-13.7103|-76.2054
pittsburgh|US|US-PA|40.4406|-79.9959
pittsburg|US|US-KS|37.4109|-94.705
pittsfield|US|US-IL|39.6078|-90.8051
pittsfield|US|US-MA|42.4501|-73.2454
piura|PE|PE-PIU|-5.1819|-80.6571
placerville|US|US-CA|38.7296|-120.7985
plaine magnien|MU|MU-GP|-20.4297|57.6697
plains|US|US-MT|47.4602|-114.8829
plainview|US|US-TX|34.1848|-101.7068
plainville|US|US-CT|41.6745|-72.8582
plant city|US|US-FL|28.0189|-82.1147
platteville|US|US-WI|42.7342|-90.4785
plattsburgh|US|US-NY|44.6995|-73.4529
plattsmouth|US|US-NE|41.0114|-95.8822
pleasanton|US|US-TX|28.9672|-98.4786
pleiku|VN|VN-CH|13.9833|108
plentywood|US|US-MT|48.7748|-104.5625
plettenberg bay|ZA|ZA-WC|-34.0527|23.3716
plovdiv|BG|BG-16|42.1539|24.75
plymouth|US|US-IN|41.3437|-86.3097
plymouth|US|US-MA|41.9584|-70.6673
plymouth|US|US-NH|43.757|-71.6881
plzen|CZ|CZ-PL|49.7475|13.3776
pocatello|US|US-ID|42.8713|-112.4455
pocos de caldas|BR|BR-MG|-21.7878|-46.5614
podgorica|ME|ME-16|42.4412|19.2631
podor|SN|SN-SL|16.6489|-14.9607
pohang|KR|KR-47|36.0292|129.3648
point hope|US|US-AK|68.3486|-166.7347
pointe a pitre|GP|GP-U-A|16.2364|-61.5346
pointe noire|CG|CG-5|-4.7761|11.8635
pokhara|NP|NP-P4|28.2669|83.9685
polokwane|ZA|ZA-LP|-23.9045|29.4689
pomezia|IT|IT-62|41.6693|12.5012
pomona|US|US-MO|36.8673|-91.9143
pompano beach|US|US-FL|26.2379|-80.1248
ponca city|US|US-OK|36.707|-97.0856
ponce|PR|PR-U-A|18.0103|-66.624
pond inlet|CA|CA-NU|72.6992|-77.9595
ponta delgada|PT|PT-20|37.7395|-25.6687
ponta grossa|BR|BR-PR|-25.095|-50.1619
ponta pora|BR|BR-MS|-22.5361|-55.7256
pontiac|US|US-IL|40.8809|-88.6298
pontiac|US|US-MI|42.6389|-83.291
pontianak|ID|ID-KB|-0.0319|109.325
popayan|CO|CO-CAU|2.4382|-76.6132
poplar bluff|US|US-MO|36.757|-90.3929
poprad|SK|SK-PV|49.0614|20.298
porbandar|IN|IN-GJ|21.6422|69.6093
pori|FI|FI-17|61.4807|21.7852
port angeles|US|US-WA|48.1182|-123.4307
port aransas|US|US-TX|27.8339|-97.0611
port au prince|HT|HT-OU|18.5435|-72.3388
port blair|IN|IN-AN|11.6661|92.7464
port clinton|US|US-OH|41.512|-82.9377
port gentil|GA|GA-8|-0.7193|8.7815
port harcourt|NG|NG-RI|4.7774|7.0134
port hardy|CA|CA-BC|50.7209|-127.4923
port hawkesbury|CA|CA-NS|45.6165|-61.3564
port hedland|AU|AU-WA|-20.3121|118.6106
port huron|US|US-MI|42.9709|-82.4249
port isabel|US|US-TX|26.0734|-97.2086
port lavaca|US|US-TX|28.615|-96.6261
port macquarie|AU|AU-NSW|-31.4308|152.9089
port mathurin|MU|MU-RO|-19.6833|63.4167
port moresby|PG|PG-NCD|-9.4772|147.1509
port of spain|TT|TT-TUP|10.6667|-61.5189
port said|EG|EG-PTS|31.2653|32.3019
port st johns|ZA|ZA-EC|-31.6229|29.5448
port sudan|SD|SD-26|19.6175|37.2164
port vila|VU|VU-SEE|-17.7365|168.3137
portage la prairie|CA|CA-MB|49.9728|-98.2926
porterville|US|US-CA|36.0652|-119.0168
portland|GB|GB-ENG|50.5675|-2.4447
portland|US|US-IN|40.4345|-84.9777
portland|US|US-ME|43.6574|-70.2589
portland|US|US-OR|45.5234|-122.6762
portland|US|US-TN|36.5817|-86.5164
porto alegre|BR|BR-RS|-30.0328|-51.2302
porto seguro|BR|BR-BA|-16.4497|-39.0647
porto velho|BR|BR-RO|-8.7619|-63.9039
porto|PT|PT-13|41.1485|-8.611
portsmouth|US|US-NH|43.077|-70.7577
portsmouth|US|US-OH|38.7317|-82.9977
porvenir|CL|CL-MA|-53.296|-70.3663
posadas|AR|AR-N|-27.3918|-55.9238
potchefstroom|ZA|ZA-NW|-26.7167|27.1
poteau|US|US-OK|35.0537|-94.6236
potosi|BO|BO-P|-19.5836|-65.7531
potsdam|US|US-NY|44.6698|-74.9813
pottstown|US|US-PA|40.2454|-75.6496
pottsville|US|US-PA|40.6857|-76.1955
poughkeepsie|US|US-NY|41.7004|-73.921
powell river|CA|CA-BC|49.8328|-124.5237
powell|US|US-WY|44.7538|-108.7573
poza rica|MX|MX-VER|20.5332|-97.4595
poznan|PL|PL-WP|52.4069|16.9299
po|BF|BF-NAO|11.1697|-1.145
prachin buri|TH|TH-25|14.0499|101.3686
prague|CZ|CZ-PR|50.088|14.4208
praia da vitoria|PT|PT-20|38.7333|-27.0667
praia|CV|CV-S|14.9315|-23.5125
prairie du chien|US|US-WI|43.0517|-91.1412
prattville|US|US-AL|32.464|-86.4597
pratt|US|US-KS|37.6439|-98.7376
preah sihanouk|KH|KH-18|10.6093|103.5296
prerov|CZ|CZ-OL|49.4551|17.4509
prescott|US|US-AZ|34.54|-112.4685
presidencia roque saenz pena|AR|AR-H|-26.7909|-60.4413
presidente prudente|BR|BR-SP|-22.1256|-51.3889
presidio|US|US-TX|29.5607|-104.3721
presque isle|US|US-ME|46.6812|-68.0159
preston|US|US-MN|43.6702|-92.0832
prestwick|GB|GB-SCT|55.4833|-4.6167
pretoria|ZA|ZA-GT|-25.7449|28.1878
preveza|GR|GR-D|38.9562|20.7505
price|US|US-UT|39.5994|-110.8107
prievidza|SK|SK-TC|48.7745|18.6275
prince albert|CA|CA-SK|53.2001|-105.7677
prince george|CA|CA-BC|53.9166|-122.753
prince rupert|CA|CA-BC|54.3151|-130.321
princeton|US|US-MN|45.57|-93.5816
prishtina|XK|XK-01|42.6727|21.1669
proserpine|AU|AU-QLD|-20.4011|148.5802
providenciales|TC|TC-PR|21.7825|-72.2521
provincetown|US|US-MA|42.053|-70.1864
provo|US|US-UT|40.2338|-111.6585
prunay|FR|FR-GES|49.1962|4.1843
pryor|US|US-OK|36.3084|-95.3169
pskov|RU|RU-PSK|57.8192|28.3318
pucallpa|PE|PE-UCA|-8.3791|-74.5539
pudasjarvi|FI|FI-14|65.3833|26.9167
puducherry|IN|IN-PY|11.9338|79.8298
puebla|MX|MX-PUE|19.0478|-98.2072
pueblo|US|US-CO|38.2545|-104.6091
puerto asis|CO|CO-PUT|0.5051|-76.4957
puerto ayacucho|VE|VE-Z|5.6605|-67.5834
puerto aysen|CL|CL-AI|-45.403|-72.6918
puerto baquerizo moreno|EC|EC-W|-0.9017|-89.6102
puerto barrios|GT|GT-IZ|15.7272|-88.5979
puerto cabello|VE|VE-G|10.4731|-68.0125
puerto cabezas|NI|NI-AN|14.0351|-83.3888
puerto carreno|CO|CO-VID|6.1904|-67.4839
puerto deseado|AR|AR-Z|-47.7513|-65.8967
puerto escondido|MX|MX-OAX|15.8628|-97.0683
puerto iguazu|AR|AR-N|-25.5991|-54.5735
puerto lempira|HN|HN-GD|15.2657|-83.7744
puerto madryn|AR|AR-U|-42.7685|-65.0383
puerto maldonado|PE|PE-MDD|-12.5895|-69.1995
puerto montt|CL|CL-LL|-41.4693|-72.9424
puerto natales|CL|CL-MA|-51.7299|-72.506
puerto obaldia|PA|PA-GY|8.6663|-77.4192
puerto penasco|MX|MX-SON|31.3172|-113.538
puerto plata|DO|DO-18|19.7934|-70.6884
puerto princesa|PH|PH-PLW|9.7392|118.7353
puerto san jose|GT|GT-ES|13.9222|-90.8191
puerto santa cruz|AR|AR-Z|-50.0192|-68.5238
puerto suarez|BO|BO-S|-18.9672|-57.8013
puerto vallarta|MX|MX-JAL|20.617|-105.2302
puerto williams|CL|CL-MA|-54.9335|-67.6096
pulaski|US|US-TN|35.1998|-87.0308
pula|HR|HR-18|44.8683|13.8481
pullman|US|US-WA|46.7313|-117.1796
pune|IN|IN-MM|18.5196|73.8554
punta arenas|CL|CL-MA|-53.1628|-70.9092
punta cana|DO|DO-11|18.5818|-68.4043
punta del este|UY|UY-MA|-34.9475|-54.9338
punta gorda|US|US-FL|26.9298|-82.0454
puntarenas|CR|CR-P|9.9769|-84.8379
puvirnituq|CA|CA-QC|60.0357|-77.2741
puyallup|US|US-WA|47.2529|-122.4443
pyeongtaek|KR|KR-41|36.9947|127.0889
pyongyang|KP|KP-01|39.0339|125.7543
qaanaaq|GL|GL-AV|77.4667|-69.2315
qaisumah|SA|SA-04|28.3112|46.1273
qaqortoq|GL|GL-KU|60.7184|-46.0356
qayyarah|IQ|IQ-NI|35.7993|43.2945
qazvin|IR|IR-26|36.2688|50.0041
qeshm|IR|IR-22|26.9492|56.2691
qingdao|CN|CN-37|36.0649|120.3804
qiqihar|CN|CN-23|47.3392|123.9615
quakertown|US|US-PA|40.4418|-75.3416
quebec|CA|CA-QC|46.8123|-71.2145
queenstown|ZA|ZA-EC|-31.8976|26.8753
quelimane|MZ|MZ-Q|-17.8786|36.8883
quellon|CL|CL-LL|-43.1182|-73.6166
queretaro|MX|MX-QUE|20.5881|-100.3881
quesnel|CA|CA-BC|52.9784|-122.4931
questa|US|US-NM|36.7039|-105.595
quetta|PK|PK-BA|30.1841|67.0014
quezaltenango|GT|GT-QZ|14.8446|-91.5232
quibdo|CO|CO-CHO|5.6919|-76.6583
quincy|US|US-IL|39.9356|-91.4099
quinhagak|US|US-AK|59.7489|-161.9158
quintero|CL|CL-VS|-32.7859|-71.5322
quito|EC|EC-P|-0.2298|-78.5249
rabat|MA|MA-04|34.0133|-6.8325
rabil|CV|CV-B|16.1298|-22.8867
racine|US|US-WI|42.7261|-87.7828
radom|PL|PL-MZ|51.4025|21.1471
rafsanjan|IR|IR-08|30.4067|55.9939
raipur|IN|IN-CT|21.2333|81.6333
rajkot|IN|IN-GJ|22.2916|70.7932
rajshahi|BD|BD-E|24.374|88.6011
ramnad|IN|IN-TN|9.3716|78.8308
ramona|US|US-CA|33.0417|-116.8681
ramsar|IR|IR-02|36.918|50.648
ramstein miesenbach|DE|DE-RP|49.4445|7.5553
rancagua|CL|CL-LI|-34.1691|-70.7405
ranchi|IN|IN-JH|23.3432|85.3094
ranfurly|NZ|NZ-OTA|-45.1333|170.1
rangely|US|US-CO|40.0875|-108.8048
rankin inlet|CA|CA-NU|62.8091|-92.0853
ranong|TH|TH-85|9.9658|98.6348
ranon|ES|ES-AS|43.5536|-6.0649
rantoul|US|US-IL|40.3084|-88.1559
rapid city|US|US-SD|44.0805|-103.231
ras al khaimah|AE|AE-RK|25.7895|55.9432
rasht|IR|IR-01|37.2761|49.5886
raton|US|US-NM|36.9034|-104.4391
ravenna|US|US-OH|41.1576|-81.2421
rawalpindi|PK|PK-PB|33.5973|73.0479
rawlins|US|US-WY|41.7911|-107.2387
rawson|AR|AR-U|-43.3003|-65.1056
raymond|US|US-MS|32.2593|-90.4226
rayong|TH|TH-21|12.681|101.258
reading|US|US-PA|40.3357|-75.9269
rebun|JP|JP-01|45.3021|141.0412
recea|RO|RO-MS|45.7133|24.9315
recife|BR|BR-PE|-8.0539|-34.8811
reconquista|AR|AR-S|-29.15|-59.65
red bluff|US|US-CA|40.1785|-122.2358
red lake|CA|CA-ON|51.0668|-93.7337
red oak|US|US-IA|41.0097|-95.2255
red wing|US|US-MN|44.5625|-92.5338
redding|US|US-CA|40.5865|-122.3917
redmond|US|US-OR|44.2726|-121.1739
redwood falls|US|US-MN|44.5394|-95.1169
reedley|US|US-CA|36.5963|-119.4504
reedsburg|US|US-WI|43.5325|-90.0026
reedsville|US|US-PA|40.664|-77.5958
reggio calabria|IT|IT-78|38.1105|15.6613
regina|CA|CA-SK|50.4501|-104.6178
rehoboth|NA|NA-HA|-23.317|17.09
reidsville|US|US-GA|32.0869|-82.1179
remada|TN|TN-83|32.3166|10.3955
reno|US|US-NV|39.5296|-119.8138
rensselaer|US|US-IN|40.9367|-87.1509
renton|US|US-WA|47.4829|-122.2171
repulse bay|CA|CA-NU|66.5291|-86.2437
reserve|US|US-LA|30.0538|-90.5517
resistencia|AR|AR-H|-27.4636|-58.9866
retalhuleu|GT|GT-RE|14.5358|-91.6785
reus|ES|ES-CT|41.1561|1.1069
revelstoke|CA|CA-BC|50.9971|-118.1953
rewa|IN|IN-MP|24.5326|81.2923
rexburg|US|US-ID|43.826|-111.7897
reyes|BO|BO-B|-14.2952|-67.3362
reykjavik|IS|IS-1|64.1355|-21.8954
reykjavik|IS|IS-2|64.1355|-21.8954
reynosa|MX|MX-TAM|26.0801|-98.2846
rheinmunster|DE|DE-BW|48.7522|8.0089
rhinelander|US|US-WI|45.6366|-89.4121
rhodes|GR|GR-L|36.4356|28.222
ribeirao preto|BR|BR-SP|-21.1775|-47.8103
riberalta|BO|BO-B|-11.0103|-66.0526
rice lake|US|US-WI|45.5061|-91.7382
richards bay|ZA|ZA-NL|-28.783|32.0377
richlands|US|US-NC|34.8993|-77.5466
richland|US|US-WA|46.2857|-119.2845
richmond|AU|AU-NSW|-33.5996|150.7514
richmond|US|US-IN|39.8289|-84.8902
richmond|US|US-KY|37.7479|-84.2946
richmond|US|US-VA|37.5538|-77.4603
ridgeland|US|US-SC|32.4807|-80.9804
rieti|IT|IT-62|42.4048|12.8574
rifle|US|US-CO|39.5347|-107.7831
riga|LV|LV-062|56.946|24.1059
rijeka|HR|HR-08|45.3267|14.4424
rijen|NL|NL-NB|51.5908|4.9194
rimini|IT|IT-45|44.0576|12.5653
ringsted|DK|DK-85|55.4426|11.7901
rio branco|BR|BR-AC|-9.9747|-67.81
rio colorado|AR|AR-R|-38.9908|-64.0957
rio cuarto|AR|AR-X|-33.1304|-64.3527
rio de janeiro|BR|BR-RJ|-22.9064|-43.1822
rio gallegos|AR|AR-Z|-51.6253|-69.2523
rio grande|AR|AR-V|-53.7877|-67.7097
rio hato|PA|PA-2|8.3794|-80.1662
riobamba|EC|EC-H|-1.6651|-78.6589
riohacha|CO|CO-LAG|11.5444|-72.9072
rioja|PE|PE-SAM|-6.0567|-77.1665
risalpur|PK|PK-KP|34.0605|71.9928
rishiri|JP|JP-01|45.1593|141.1963
rivadavia|AR|AR-A|-24.1855|-62.8853
rivas|NI|NI-RI|11.4398|-85.8275
riverside|US|US-CA|33.9534|-117.3962
riverton|US|US-WY|43.025|-108.3801
rivne|UA|UA-19|50.6204|26.237
riyadh|SA|SA-01|24.6877|46.7219
rize|TR|TR-53|41.0208|40.5219
roanoke|US|US-VA|37.271|-79.9414
roberval|CA|CA-QC|48.5168|-72.2324
robinson|US|US-IL|39.0053|-87.7392
robore|BO|BO-S|-18.3347|-59.7614
robstown|US|US-TX|27.7903|-97.6689
rochelle|US|US-IL|41.9239|-89.0687
rochester|US|US-IN|41.0648|-86.2158
rochester|US|US-MN|44.0216|-92.4699
rochester|US|US-NH|43.3045|-70.9756
rochester|US|US-NY|43.1548|-77.6156
rock falls|US|US-IL|41.7798|-89.689
rock hill|US|US-SC|34.9249|-81.0251
rock springs|US|US-WY|41.5875|-109.2029
rockhampton|AU|AU-QLD|-23.3803|150.506
rockingham|US|US-NC|34.9393|-79.7739
rockland|US|US-ME|44.1037|-69.1089
rockport|US|US-TX|28.0208|-97.056
rocksprings|US|US-TX|30.0158|-100.2054
rockwall|US|US-TX|32.9312|-96.4597
rockwood|US|US-TN|35.8656|-84.6849
rocky mount|US|US-NC|35.9382|-77.7905
rodby|DK|DK-85|54.695|11.3889
rogers city|US|US-MI|45.4214|-83.8183
rogers|US|US-AR|36.332|-94.1185
roi et|TH|TH-45|16.0567|103.6531
rolla|US|US-ND|48.8578|-99.6179
rome|IT|IT-62|41.8919|12.5113
rome|US|US-GA|34.257|-85.1647
rome|US|US-NY|43.2129|-75.4557
romney marsh|GB|GB-ENG|51.023|0.915
ronan|US|US-MT|47.5288|-114.1015
ronneby|SE|SE-K|56.21|15.276
ronne|DK|DK-84|55.1009|14.7066
roosevelt|US|US-UT|40.2994|-109.9888
roros|NO|NO-50|62.5747|11.3842
rorvik|NO|NO-50|64.862|11.2373
rosario|AR|AR-S|-32.9468|-60.6393
roseau|US|US-MN|48.8461|-95.7628
rosebud|US|US-SD|43.2328|-100.8535
roseburg|US|US-OR|43.2165|-123.3417
rosh pina|IL|IL-Z|32.9689|35.5418
rosharon|US|US-TX|29.3522|-95.4602
roskilde|DK|DK-85|55.6415|12.0803
rosso|MR|MR-06|16.5138|-15.805
rostov on don|RU|RU-ROS|47.22|39.7077
rost|NO|NO-18|67.5175|12.1176
roswell|US|US-NM|33.3944|-104.5249
rota|ES|ES-AN|36.6236|-6.36
rotorua|NZ|NZ-BOP|-38.1387|176.2452
rotterdam|NL|NL-ZH|51.9225|4.4792
roundup|US|US-MT|46.4452|-108.5418
rourkela|IN|IN-OR|22.225|84.8641
rouyn noranda|CA|CA-QC|48.2366|-79.0231
rovaniemi|FI|FI-10|66.499|25.6887
roxas city|PH|PH-CAP|11.5853|122.7511
rugby|US|US-ND|48.3689|-99.9962
rundu|NA|NA-KE|-17.918|19.7731
rural retreat|US|US-VA|36.8937|-81.2759
rurrenabaque|BO|BO-B|-14.4412|-67.5278
rush city|US|US-MN|45.6855|-92.9655
russellville|US|US-AR|35.2784|-93.1338
russell|US|US-KS|38.8953|-98.861
ruston|US|US-LA|32.5232|-92.6379
rutherfordton|US|US-NC|35.3693|-81.9568
rutland|US|US-VT|43.6106|-72.9726
rutshuru|CD|CD-NK|-1.1867|29.4467
s rnak|TR|TR-73|37.5139|42.4543
saarbrucken|DE|DE-SL|49.2326|7.0098
sabadell|ES|ES-CT|41.5433|2.1094
sabha|LY|LY-SB|27.0377|14.4283
sabzevar|IR|IR-09|36.2126|57.6819
sacramento|US|US-CA|38.5816|-121.4944
sadah|YE|YE-SD|16.9402|43.7639
sado|JP|JP-15|38.025|138.3593
safford|US|US-AZ|32.834|-109.7076
saga|JP|JP-41|33.2333|130.3
saghez|IR|IR-12|36.2499|46.2735
saginaw|US|US-MI|43.4195|-83.9508
saguache|US|US-CO|38.0875|-106.142
saguenay|CA|CA-QC|48.4168|-71.0657
saint anne|GG|GG-A|49.7155|-2.2076
saint catherine|EG|EG-JS|28.5619|33.9493
saint christophe|IT|IT-23|45.7541|7.3472
saint cloud|US|US-MN|45.5608|-94.1625
saint dizier|FR|FR-GES|48.6377|4.9489
saint georges|GD|GD-GE|12.0529|-61.7523
saint hubert|BE|BE-WLX|50.0267|5.374
saint jacques de la lande|FR|FR-BRE|48.0647|-1.7209
saint john|CA|CA-NB|45.2708|-66.0562
saint laurent du maroni|GF|GF-SL|5.5015|-54.0292
saint leonard|CA|CA-NB|47.1632|-67.9246
saint louis|SN|SN-SL|16.0179|-16.4896
saint paul|US|US-MN|44.9444|-93.0933
saint peter port|GG|GG-G|49.4598|-2.5353
saint pierre|PM|PM-SP|46.7791|-56.1773
saint pierre|RE|RE-SR|-21.3393|55.4781
saint sauveur|FR|FR-BFC|47.8053|6.3858
saint sylvain|FR|FR-NOR|49.0562|-0.2176
sainte marie|RE|RE-SD|-20.8969|55.5506
sainyabuli|LA|LA-XA|19.2576|101.7103
salalah|OM|OM-ZU|17.0151|54.0924
salamanca|ES|ES-CL|40.9688|-5.6639
salavan|LA|LA-SL|15.7165|106.4174
salekhard|RU|RU-YAN|66.5337|66.6096
salem|IN|IN-TN|11.6538|78.1554
salem|US|US-IL|38.627|-88.9456
salem|US|US-OR|44.9429|-123.0351
salerno|IT|IT-72|40.6755|14.7933
salida|US|US-CO|38.5347|-105.9989
salima|MW|MW-SA|-13.7804|34.4587
salinas|US|US-CA|36.6777|-121.6555
salina|US|US-KS|38.8403|-97.6114
salisbury|GB|GB-ENG|51.0693|-1.7957
salisbury|US|US-MD|38.3607|-75.5994
salisbury|US|US-NC|35.671|-80.4742
sallisaw|US|US-OK|35.4604|-94.7875
salluit|CA|CA-QC|62.2041|-75.6434
salmon|US|US-ID|45.1758|-113.8959
salon|FR|FR-PAC|43.6423|5.0948
salt lake city|US|US-UT|40.7608|-111.891
salta|AR|AR-A|-24.8065|-65.42
saltillo|MX|MX-COA|25.426|-100.9796
salto del guaira|PY|PY-14|-24.0633|-54.3076
salto|UY|UY-SA|-31.3881|-57.9598
saluda|US|US-VA|37.606|-76.5949
salvador|BR|BR-BA|-12.9756|-38.491
salzburg|AT|AT-5|47.7994|13.044
samana|DO|DO-20|19.204|-69.3341
samara|RU|RU-SAM|53.2077|50.1355
samarkand|UZ|UZ-SA|39.6546|66.9645
sambava|MG|MG-D|-14.2667|50.1667
samedan|CH|CH-GR|46.534|9.8728
same|TZ|TZ-09|-4.0667|37.7333
samsun|TR|TR-55|41.2798|36.3361
san andreas|US|US-CA|38.196|-120.6805
san andres|CO|CO-SAP|12.5786|-81.6997
san angelo|US|US-TX|31.4638|-100.437
san antonio del tachira|VE|VE-S|7.8112|-72.4444
san antonio|US|US-TX|29.4241|-98.4936
san bartolome|ES|ES-CN|29.0009|-13.613
san benito|GT|GT-PE|16.9168|-89.919
san bernardino|US|US-CA|34.1083|-117.2898
san borja|BO|BO-B|-14.8519|-66.7495
san carlos de bariloche|AR|AR-R|-41.1456|-71.3082
san carlos del zulia|VE|VE-V|9.001|-71.9268
san carlos|AR|AR-M|-33.7746|-69.043
san carlos|US|US-CA|37.5072|-122.2605
san carlos|VE|VE-H|9.6642|-68.5866
san cristobal|VE|VE-S|7.7659|-72.2358
san damiano|IT|IT-45|44.8334|8.0635
san diego|US|US-CA|32.7157|-117.1647
san felipe|VE|VE-U|10.3401|-68.743
san fernando de apure|VE|VE-C|7.8896|-67.4718
san francisco|US|US-CA|37.7749|-122.4194
san giovanni rotondo|IT|IT-75|41.7064|15.7277
san ignacio de velasco|BO|BO-S|-16.3777|-60.9647
san javier|ES|ES-MC|37.8063|-0.8374
san jose del cabo|MX|MX-BCS|23.0541|-109.7037
san jose del guaviare|CO|CO-GUV|2.568|-72.6397
san jose|CR|CR-A|9.9339|-84.0849
san jose|CR|CR-SJ|9.9339|-84.0849
san jose|PH|PH-MDC|12.3528|121.0676
san jose|US|US-CA|37.3394|-121.895
san juan de los morros|VE|VE-J|9.9125|-67.354
san juan de marcona|PE|PE-ICA|-15.3653|-75.1622
san juan|AR|AR-J|-31.5373|-68.5257
san juan|PR|PR-U-A|18.4663|-66.1057
san julian|AR|AR-Z|-49.307|-67.7298
san luis obispo|US|US-CA|35.2828|-120.6596
san luis potosi|MX|MX-SLP|22.1523|-100.9713
san luis|AR|AR-D|-33.2914|-66.3247
san marcos|US|US-TX|29.8833|-97.9414
san martin|AR|AR-M|-33.0834|-68.4731
san matias|BO|BO-S|-16.3597|-58.4004
san miguel de tucuman|AR|AR-T|-26.816|-65.2105
san miguel|SV|SV-SM|13.4826|-88.1821
san pedro sula|HN|HN-CR|15.5059|-88.0259
san rafael|AR|AR-M|-34.6153|-68.3324
san saba|US|US-TX|31.1957|-98.7181
san salvador de jujuy|AR|AR-Y|-24.1928|-65.2934
san salvador|SV|SV-PA|13.6894|-89.1872
san salvador|SV|SV-SS|13.6894|-89.1872
san vicente del caguan|CO|CO-CAQ|2.1217|-74.7661
sanaa|YE|YE-SA|15.3545|44.2065
sand point|US|US-AK|55.336|-160.5007
sand springs|US|US-OK|36.1398|-96.1089
sandakan|MY|MY-12|5.8402|118.1179
sandane|NO|NO-46|61.7728|6.215
sandefjord|NO|NO-39|59.1312|10.2167
sandersville|US|US-GA|32.9815|-82.8101
sandpoint|US|US-ID|48.2766|-116.5532
sanford|US|US-ME|43.4393|-70.7742
sanford|US|US-NC|35.4799|-79.1803
sanikiluaq|CA|CA-NU|56.5411|-79.2258
sanirajak|CA|CA-NU|68.7913|-81.236
sanl urfa|TR|TR-63|37.1671|38.7939
santa ana|SV|SV-SA|13.9883|-89.5568
santa ana|US|US-CA|33.7456|-117.8678
santa barbara|US|US-CA|34.4208|-119.6982
santa clara|CU|CU-05|22.4071|-79.9658
santa cruz da graciosa|PT|PT-20|39.0858|-28.0058
santa cruz das flores|PT|PT-20|39.4578|-31.1299
santa cruz|BO|BO-S|-17.7863|-63.1812
santa elena de uairen|VE|VE-F|4.6023|-61.1102
santa fe|AR|AR-S|-31.6488|-60.7087
santa fe|US|US-NM|35.687|-105.9378
santa maria|BR|BR-RS|-29.6842|-53.8069
santa maria|US|US-CA|34.953|-120.4357
santa marta|CO|CO-MAG|11.2386|-74.1943
santa monica|US|US-CA|34.0195|-118.4914
santa rosa|AR|AR-L|-36.6162|-64.2899
santa rosa|BO|BO-B|-14.0772|-66.7935
santa rosa|EC|EC-O|-3.4557|-79.9637
santa rosa|US|US-CA|38.4405|-122.7144
santa rosa|US|US-NM|34.9387|-104.6825
santa teresa|US|US-NM|31.8559|-106.6392
santa ynez|US|US-CA|34.6144|-120.0799
santander|ES|ES-CB|43.4659|-3.8049
santarem|BR|BR-PA|-2.4431|-54.7083
santiago de compostela|ES|ES-GA|42.8805|-8.5457
santiago del estero|AR|AR-G|-27.8005|-64.2628
santiago|CL|CL-RM|-33.4569|-70.6483
santiago|CU|CU-13|20.0229|-75.8217
santiago|DO|DO-25|19.4504|-70.6908
santiago|EC|EC-S|-3.4035|-78.5815
santiago|PA|PA-9|8.1|-80.9833
santo angelo|BR|BR-RS|-28.2992|-54.2631
santo domingo|CL|CL-VS|-33.6361|-71.6272
santo domingo|DO|DO-01|18.4719|-69.8923
sanya|CN|CN-46|18.2544|109.5095
sao gabriel da cachoeira|BR|BR-AM|-0.1181|-67.0853
sao jose do rio preto|BR|BR-SP|-20.8197|-49.3794
sao jose dos campos|BR|BR-SP|-23.1794|-45.8869
sao luis|BR|BR-MA|-2.5297|-44.3028
sao paulo|BR|BR-SP|-23.5475|-46.6361
sao pedro da aldeia|BR|BR-RJ|-22.8392|-42.1028
sao pedro|CV|CV-B|16.829|-25.0658
sao tome|ST|ST-01|0.3376|6.7299
sapporo|JP|JP-01|43.0667|141.35
sar cam|TR|TR-01|37.1517|35.5077
sarajevo|BA|BA-BIH|43.8486|18.3564
sarakhs|IR|IR-09|36.5449|61.1577
saranac lake|US|US-NY|44.3295|-74.1313
saransk|RU|RU-MO|54.1849|45.1717
saratoga|US|US-WY|41.455|-106.8064
saratov|RU|RU-SAR|51.5405|45.9901
saravena|CO|CO-ARA|6.9632|-71.8823
sargodha|PK|PK-PB|32.0859|72.6742
sarh|TD|TD-MC|9.1456|18.3833
sari|IR|IR-02|36.5633|53.0601
sarmellek|HU|HU-ZA|46.7122|17.1687
sarmi|ID|ID-PA|-1.853|138.7509
sarnia|CA|CA-ON|42.9787|-82.4041
sarzana|IT|IT-42|44.1118|9.9622
saskatoon|CA|CA-SK|52.1324|-106.6689
sassandra|CI|CI-BS|4.9538|-6.0853
satu mare|RO|RO-SM|47.7993|22.8626
sauk centre|US|US-MN|45.7375|-94.9525
sault ste marie|CA|CA-ON|46.5168|-84.3333
sault ste marie|US|US-MI|46.4953|-84.3453
saurimo|AO|AO-LSU|-9.6608|20.3916
savannah|US|US-GA|32.0835|-81.0998
savannah|US|US-TN|35.2248|-88.2492
savanna|US|US-IL|42.0945|-90.1568
save|BJ|BJ-CO|8.0342|2.4866
savonlinna|FI|FI-04|61.8699|28.88
savoonga|US|US-AK|63.6942|-170.4789
savoy|US|US-IL|40.0548|-88.2517
savusavu|FJ|FJ-N|-16.7794|179.3356
sayama|JP|JP-13|35.853|139.4121
scammon bay|US|US-AK|61.8428|-165.5817
scappoose|US|US-OR|45.7543|-122.8776
scarborough|TT|TT-TOB|11.1823|-60.7352
schenectady|US|US-NY|42.8142|-73.9396
schkeuditz|DE|DE-SN|51.3968|12.2214
schwabisch hall|DE|DE-BW|49.1113|9.7391
scott city|US|US-KS|38.4825|-100.9071
scottsbluff|US|US-NE|41.8666|-103.6672
scottsboro|US|US-AL|34.6723|-86.0341
scottsdale|US|US-AZ|33.5092|-111.899
searcy|US|US-AR|35.2506|-91.7362
seattle|US|US-WA|47.6062|-122.3321
sebastian|US|US-FL|27.8164|-80.4706
sebring|US|US-FL|27.4956|-81.4409
secovlje|SI|SI-090|45.4767|13.6233
sedalia|US|US-MO|38.7045|-93.2283
sedlec|CZ|CZ-VY|48.7789|16.6939
sedona|US|US-AZ|34.8697|-111.761
segrate|IT|IT-25|45.4919|9.2981
seguin|US|US-TX|29.5688|-97.9647
sekondi takoradi|GH|GH-WP|4.9268|-1.7577
selawik|US|US-AK|66.6039|-160.0069
selcuk|TR|TR-35|37.9514|27.3685
selebi phikwe|BW|BW-SP|-21.9789|27.843
selinsgrove|US|US-PA|40.799|-76.8622
selma|US|US-AL|32.4074|-87.0211
selmer|US|US-TN|35.1701|-88.5923
semarang|ID|ID-JT|-6.9931|110.4208
semey|KZ|KZ-ABA|50.4206|80.2502
seminole|US|US-OK|35.2245|-96.6706
seminole|US|US-TX|32.719|-102.6449
semnan|IR|IR-20|35.5769|53.3921
senanga|ZM|ZM-01|-16.1167|23.2667
sendai|JP|JP-04|38.2667|140.8667
sentani|ID|ID-PA|-2.5691|140.5127
seongnam|KR|KR-41|37.4386|127.1378
seosan|KR|KR-44|36.7817|126.4522
seoul|KR|KR-11|37.566|126.9784
seoul|KR|KR-28|37.566|126.9784
sepang|MY|MY-10|2.6931|101.7498
sept iles|CA|CA-QC|50.2001|-66.3821
serenje|ZM|ZM-02|-13.2325|30.2352
serui|ID|ID-PA|-1.8802|136.2426
sesheke|ZM|ZM-01|-17.4759|24.2968
setif|DZ|DZ-19|36.1911|5.4137
sevierville|US|US-TN|35.8682|-83.5618
seville|ES|ES-AN|37.3828|-5.9732
seward|US|US-AK|60.1043|-149.4435
seyhan|TR|TR-01|36.9875|35.3059
sfax|TN|TN-61|34.7406|10.7603
shahrekord|IR|IR-14|32.3261|50.8572
shahrud|IR|IR-20|36.4182|54.9763
shakawe|BW|BW-NW|-18.3654|21.8422
shamokin|US|US-PA|40.8626|-76.7944
shanghai|CN|CN-31|31.2222|121.4581
shannan|CN|CN-54|29.243|91.7724
shannon|IE|IE-CE|52.7039|-8.8642
sharjah|AE|AE-SH|25.3342|55.4122
sharm el sheikh|EG|EG-JS|27.9158|34.3299
shawano|US|US-WI|44.7822|-88.609
shawnee|US|US-OK|35.3273|-96.9253
sheberghan|AF|AF-JOW|36.6676|65.7529
sheboygan|US|US-WI|43.7508|-87.7145
shelbyville|US|US-IN|39.5214|-85.7769
shelbyville|US|US-TN|35.4834|-86.4603
shelby|US|US-MT|48.5053|-111.857
shelby|US|US-NC|35.2924|-81.5356
sheldon|US|US-IA|43.1811|-95.8561
shell mera|EC|EC-Y|-1.5054|-78.0633
shelton|US|US-WA|47.2151|-123.1007
shenandoah|US|US-IA|40.7656|-95.3722
shenyang|CN|CN-21|41.7922|123.4328
shenzhen|CN|CN-44|22.5455|114.0683
sherbrooke|CA|CA-QC|45.4001|-71.8991
sheridan|US|US-WY|44.7972|-106.9562
shijiazhuang|CN|CN-13|38.0414|114.4786
shillong|IN|IN-ML|25.5689|91.8831
shimoga|IN|IN-KA|13.9316|75.5679
shimonoseki|JP|JP-35|34.1674|131.0001
shindand|AF|AF-FRA|33.3029|62.1474
shinkamigoto|JP|JP-42|32.9833|129.0833
shintomi|JP|JP-45|32.0632|131.4869
shinyanga|TZ|TZ-22|-3.6639|33.4212
shirahama|JP|JP-30|33.6833|135.35
shiraz|IR|IR-07|29.6103|52.5311
shirley|US|US-NY|40.8015|-72.8676
shishmaref|US|US-AK|66.2562|-166.0723
shonai|JP|JP-06|38.8485|139.9031
shoshoni|US|US-WY|43.2358|-108.1104
show low|US|US-AZ|34.2542|-110.0298
showt|IR|IR-04|39.2192|44.77
shreveport|US|US-LA|32.5251|-93.7502
shrewsbury|GB|GB-ENG|52.7101|-2.7521
shymkent|KZ|KZ-YUZ|42.3099|69.6004
sialkot|PK|PK-PB|32.4927|74.5313
siauliai|LT|LT-SA|55.9333|23.3167
sibiti|CG|CG-2|-3.6819|13.3499
sibiu|RO|RO-SB|45.8|24.15
sibi|PK|PK-BA|29.543|67.8773
sibolga|ID|ID-SU|1.7402|98.7812
siborong borong|ID|ID-SU|2.2125|98.9729
sibu|MY|MY-13|2.3|111.8167
siddharthanagar|NP|NP-P5|27.5|83.45
sidney|US|US-MT|47.7167|-104.1563
sidney|US|US-NE|41.1428|-102.978
siem reap|KH|KH-17|13.3618|103.8606
siguiri|GN|GN-K|11.4228|-9.1685
siirt|TR|TR-56|37.9293|41.9413
sikeston|US|US-MO|36.8767|-89.5879
silao|MX|MX-GUA|20.9436|-101.427
silchar|IN|IN-AS|24.8273|92.7979
siler city|US|US-NC|35.7235|-79.4622
siliguri|IN|IN-WB|26.71|88.4285
siloam springs|US|US-AR|36.1881|-94.5405
silver city|US|US-NM|32.7701|-108.2803
simferopol|UA|UA-43|44.9572|34.1108
sindal|DK|DK-81|57.4712|10.2031
singapore|SG|SG-04|1.2897|103.8501
sinop|TR|TR-57|42.0268|35.1625
sint truiden|BE|BE-VLI|50.8168|5.1865
sintang|ID|ID-KB|0.0667|111.5
sinton|US|US-TX|28.0367|-97.5092
sintra|PT|PT-11|38.4757|-9.3883
sion|CH|CH-VS|46.2274|7.3556
sioux city|US|US-IA|42.5|-96.4003
sioux falls|US|US-SD|43.5437|-96.728
sioux lookout|CA|CA-ON|50.0991|-91.9216
siren|US|US-WI|45.7858|-92.381
sisimiut|GL|GL-QA|66.9395|-53.6735
sisseton|US|US-SD|45.6647|-97.0498
siteki|SZ|SZ-LU|-26.4525|31.9472
sitiawan|MY|MY-08|4.2168|100.6996
sitka|US|US-AK|57.0532|-135.3309
sittwe|MM|MM-16|20.1462|92.8983
sivas|TR|TR-58|39.7483|37.0161
sivrihisar|TR|TR-26|39.4504|31.5341
skagway|US|US-AK|59.4583|-135.3139
skaneateles|US|US-NY|42.947|-76.4291
skelleftea|SE|SE-AC|64.7507|20.9528
skiathos|GR|GR-E|39.1623|23.4909
skive|DK|DK-82|56.567|9.0271
skjern|DK|DK-82|55.95|8.5
skovde|SE|SE-Q|58.3912|13.8451
slave lake|CA|CA-AB|55.2834|-114.769
slayton|US|US-MN|43.9877|-95.7558
sleaford|GB|GB-ENG|52.9983|-0.4094
sliac|SK|SK-BC|48.6167|19.1371
slidell|US|US-LA|30.2752|-89.7812
sligo|IE|IE-SO|54.2697|-8.4694
smith center|US|US-KS|39.7792|-98.7851
smithers|CA|CA-BC|54.7804|-127.1743
smithfield|US|US-NC|35.5085|-78.3394
smyrna|US|US-TN|35.9828|-86.5186
snyder|US|US-TX|32.7179|-100.9176
sochi|RU|RU-KDA|43.597|39.7248
socorro|US|US-NM|34.0584|-106.8914
soda springs|US|US-ID|42.6544|-111.6047
sodankyla|FI|FI-10|67.4167|26.6
soderhamn|SE|SE-X|61.3037|17.0592
sofia|BG|BG-22|42.6975|23.3242
sogndal|NO|NO-46|61.2291|7.0967
sokode|TG|TG-C|8.9833|1.1333
sokoto|NG|NG-SO|13.0627|5.2432
solapur|IN|IN-MM|17.6715|75.9104
sola|VU|VU-TOB|-13.8761|167.5517
soldotna|US|US-AK|60.4878|-151.0583
solon springs|US|US-WI|46.3533|-91.8224
solwesi|ZM|ZM-06|-12.1688|26.3894
somerset|US|US-KY|37.092|-84.6041
somerset|US|US-PA|40.0084|-79.0781
somerville|US|US-NJ|40.5743|-74.6099
somerville|US|US-TN|35.2437|-89.3501
sonderborg|DK|DK-83|54.909|9.7892
songea|TZ|TZ-21|-10.6833|35.65
sonora|US|US-TX|30.5669|-100.6434
sorong|ID|ID-PB|-0.8796|131.261
soroti|UG|UG-E|1.7146|33.6111
souanke|CG|CG-13|2.0597|14.1322
souda|GR|GR-M|35.4872|24.0734
south bend|US|US-IN|41.6834|-86.25
south boston|US|US-VA|36.6987|-78.9014
south haven|US|US-MI|42.4031|-86.2736
south lake tahoe|US|US-CA|38.9332|-119.9843
south tarawa|KI|KI-G|1.3278|172.977
southampton|GB|GB-ENG|50.904|-1.4043
southend on sea|GB|GB-ENG|51.5378|0.7143
southport|GB|GB-ENG|53.6458|-3.0101
southport|US|US-NC|33.9182|-78.0193
sowa|BW|BW-ST|-20.564|26.224
soyo|AO|AO-ZAI|-6.1349|12.3689
spanish fork|US|US-UT|40.115|-111.6549
spartanburg|US|US-SC|34.9496|-81.932
sparta|US|US-IL|38.1231|-89.7018
sparta|US|US-TN|35.9259|-85.4641
sparta|US|US-WI|43.9441|-90.8129
spa|BE|BE-WLG|50.4838|5.8667
spearfish|US|US-SD|44.4908|-103.8594
spencer|US|US-IA|43.1414|-95.1444
split|HR|HR-17|43.5089|16.4392
spokane|US|US-WA|47.6597|-117.4291
spring green|US|US-WI|43.1753|-90.0679
springbok|ZA|ZA-NC|-29.6643|17.8865
springbrook|CA|CA-AB|52.1792|-113.8798
springdale|US|US-AR|36.1867|-94.1288
springerville|US|US-AZ|34.1336|-109.2883
springfield|US|US-CO|37.4084|-102.6144
springfield|US|US-IL|39.8017|-89.6437
springfield|US|US-KY|37.6853|-85.2222
springfield|US|US-MO|37.2153|-93.2982
springfield|US|US-OH|39.9242|-83.8088
springfield|US|US-TN|36.5092|-86.885
srinagar|IN|IN-JK|34.0857|74.8056
st anthony|CA|CA-NL|51.3704|-55.5974
st augustine|US|US-FL|29.8947|-81.3145
st charles|US|US-MO|38.7839|-90.4812
st gallen|CH|CH-SG|47.4239|9.3748
st george|US|US-UT|37.1041|-113.5841
st ives|GB|GB-ENG|52.3325|-0.0766
st james|US|US-MN|43.9825|-94.6269
st johns|CA|CA-NL|47.5649|-52.7093
st johns|US|US-AZ|34.5059|-109.3609
st joseph|US|US-MO|39.7686|-94.8466
st louis|US|US-MO|38.6273|-90.1979
st marys|GB|GB-ENG|49.9172|-6.2952
st marys|US|US-AK|62.0534|-163.1779
st paul|US|US-MN|44.9444|-93.0933
st petersburg|RU|RU-SPE|59.9386|30.3141
st petersburg|US|US-FL|27.7709|-82.6793
st simons island|US|US-GA|31.1505|-81.3695
stanley|FK|FK-U-A|-51.6938|-57.857
stanley|US|US-ND|48.3172|-102.3904
staples|US|US-MN|46.3555|-94.7922
starkville|US|US-MS|33.4505|-88.8196
state college|US|US-PA|40.7934|-77.86
statesboro|US|US-GA|32.4488|-81.7832
statesville|US|US-NC|35.7826|-80.8873
stavanger|NO|NO-11|58.9701|5.7333
stavropol|RU|RU-STA|45.0344|41.9642
steamboat springs|US|US-CO|40.485|-106.8317
steenokkerzeel|BE|BE-VBR|50.9185|4.5099
stephenville|US|US-TX|32.2207|-98.2023
sterling|US|US-CO|40.6255|-103.2077
steubenville|US|US-OH|40.3698|-80.634
stevens point|US|US-WI|44.5236|-89.5746
stewart|CA|CA-BC|55.936|-129.9866
stigler|US|US-OK|35.2537|-95.123
stillwater|US|US-OK|36.1156|-97.0584
stockholm|SE|SE-AB|59.3294|18.0687
stockton|US|US-CA|37.9577|-121.2908
stoneville|US|US-NC|36.4665|-79.907
storm lake|US|US-IA|42.6411|-95.2097
stornoway|GB|GB-SCT|58.2093|-6.3865
storuman|SE|SE-AC|65.0959|17.1173
strasbourg|FR|FR-GES|48.5839|7.7455
stratford|CA|CA-ON|43.3668|-80.9497
struer|DK|DK-82|56.4921|8.594
stuart|US|US-FL|27.1976|-80.2528
sturgeon bay|US|US-WI|44.8342|-87.377
sturgis|US|US-KY|37.5467|-87.9839
sturgis|US|US-MI|41.7992|-85.4191
sturgis|US|US-SD|44.4097|-103.5091
stuttgart|DE|DE-BW|48.7823|9.177
stuttgart|US|US-AR|34.5004|-91.5526
stykkisholmur|IS|IS-3|65.0754|-22.7298
subang|MY|MY-10|3.15|101.5333
sublette|US|US-KS|37.4817|-100.8438
suceava|RO|RO-SV|47.6333|26.25
sucre|BO|BO-H|-19.0333|-65.2627
sudbury|CA|CA-ON|46.49|-80.99
suffolk|US|US-VA|36.7284|-76.585
suhaj|EG|EG-SHG|26.557|31.6948
suhar|OM|OM-BS|24.3474|56.7094
sukagawa|JP|JP-07|37.2833|140.3833
sukkur|PK|PK-SD|27.7032|68.8589
sulaymaniyah|IQ|IQ-SW|35.565|45.4329
sullivan|US|US-MO|38.2081|-91.1604
sulphur springs|US|US-TX|33.1385|-95.6011
sulphur|US|US-LA|30.2366|-93.3774
sumbawanga|TZ|TZ-20|-7.9667|31.6167
sumbe|AO|AO-CUS|-11.206|13.8437
summerville|US|US-SC|33.0185|-80.1756
sumter|US|US-SC|33.9204|-80.3415
sunnyside|US|US-WA|46.3237|-120.0086
sunriver|US|US-OR|43.884|-121.4386
sunyani|GH|GH-BO|7.3399|-2.3268
suomussalmi|FI|FI-05|64.8869|28.9078
superior|US|US-WI|46.7208|-92.1041
surabaya|ID|ID-JI|-7.2492|112.7508
surakarta|ID|ID-JT|-7.5561|110.8317
surat thani|TH|TH-84|9.1401|99.3331
surat|IN|IN-GJ|21.1959|72.8302
surgut|RU|RU-KHM|61.2576|73.4178
surigao city|PH|PH-SUN|9.789|125.495
surkhet|NP|NP-P6|28.5175|81.7787
susanville|US|US-CA|40.4163|-120.653
sussex|US|US-NJ|41.0582|-74.7527
sutton|US|US-WV|38.6645|-80.7098
suwon|KR|KR-41|37.2782|127.0316
sveg|SE|SE-Z|62.0341|14.3658
svendborg|DK|DK-83|55.0598|10.6068
svolvaer|NO|NO-18|68.2342|14.5683
swainsboro|US|US-GA|32.5974|-82.3337
swansea|GB|GB-WLS|51.6208|-3.9432
swanton|US|US-VT|44.9181|-73.1243
sweetwater|US|US-TX|32.471|-100.4059
swift current|CA|CA-SK|50.2834|-107.8013
sydney|AU|AU-NSW|-33.8678|151.2073
sydney|CA|CA-NS|46.1351|-60.1831
syktyvkar|RU|RU-KO|61.6639|50.8163
sylacauga|US|US-AL|33.1732|-86.2516
sylhet|BD|BD-G|24.899|91.872
sylvania|US|US-GA|32.7504|-81.6368
sylva|US|US-NC|35.3737|-83.226
syracuse|US|US-KS|37.9807|-101.7543
syracuse|US|US-NY|43.0481|-76.1474
szczecin|PL|PL-ZP|53.4289|14.553
szeged|HU|HU-CS|46.253|20.1482
szolnok|HU|HU-JN|47.1807|20.1984
tabarka|TN|TN-32|36.9544|8.758
tabas|IR|IR-21|33.5959|56.9244
tabatinga|BR|BR-AM|-4.2312|-69.9386
taba|EG|EG-JS|29.492|34.8957
tabora|TZ|TZ-24|-5.0162|32.8266
tabou|CI|CI-BS|4.423|-7.3528
tabriz|IR|IR-03|38.08|46.2919
tabuk|SA|SA-07|28.3998|36.5715
tachikawa|JP|JP-13|35.7091|139.4189
tacloban city|PH|PH-LEY|11.2433|125.0047
tacna|PE|PE-TAC|-18.0146|-70.2536
tacoma|US|US-WA|47.2529|-122.4443
tacuarembo|UY|UY-TA|-31.7188|-55.9792
tadmur|SY|SY-HI|34.5624|38.284
tahlequah|US|US-OK|35.9154|-94.97
tahoua|NE|NE-5|14.8888|5.2692
taichung|TW|TW-TXG|24.1469|120.6839
taif|SA|SA-02|21.2703|40.4158
tainan|TW|TW-TNN|22.9926|120.2051
taipei|TW|TW-TPE|25.0531|121.5264
taiyuan|CN|CN-14|37.8694|112.5603
taiz|YE|YE-TA|13.5795|44.0209
takamatsu|JP|JP-37|34.3333|134.05
taketomi|JP|JP-47|24.361|123.7484
talara|PE|PE-PIU|-4.5772|-81.2719
taldykorgan|KZ|KZ-JET|45.0156|78.3739
talkeetna|US|US-AK|62.3239|-150.1094
talladega|US|US-AL|33.4359|-86.1058
tallahassee|US|US-FL|30.4383|-84.2807
tallinn|EE|EE-37|59.437|24.7535
tallulah|US|US-LA|32.4085|-91.1868
tamale|GH|GH-NP|9.4008|-0.8393
tamanrasset|DZ|DZ-11|22.785|5.5228
tambacounda|SN|SN-TC|13.7707|-13.6673
tame|CO|CO-ARA|6.4607|-71.7362
tampa|US|US-FL|27.9475|-82.4584
tamworth|AU|AU-NSW|-31.0905|150.9291
tan tan|MA|MA-10|28.438|-11.1032
tanah merah|ID|ID-PS|-6.0976|140.3065
tandil|AR|AR-B|-37.3287|-59.1369
tanga|TZ|TZ-25|-5.0689|39.0988
tangier|MA|MA-01|35.7673|-5.7998
tangier|US|US-VA|37.8262|-75.9916
taos|US|US-NM|36.4073|-105.5731
taoyuan|TW|TW-TAO|24.9937|121.297
tapachula|MX|MX-CHP|14.9107|-92.2645
tappahannock|US|US-VA|37.9254|-76.8591
tarakan|ID|ID-KU|3.3133|117.5915
tarama|JP|JP-47|24.6685|124.7026
tarapoto|PE|PE-SAM|-6.5014|-76.3656
tarauaca|BR|BR-AC|-8.1614|-70.7656
taraz|KZ|KZ-ZHA|42.898|71.3733
tarboro|US|US-NC|35.8968|-77.5358
taree|AU|AU-NSW|-31.911|152.4539
tarija|BO|BO-T|-21.5355|-64.7296
tarsus|TR|TR-33|36.9177|34.8928
tartagal|AR|AR-A|-22.5168|-63.8056
tartu|EE|EE-7B|58.3806|26.7251
tashkent|UZ|UZ-TO|41.2647|69.2163
tasiilaq|GL|GL-SE|65.6145|-37.6368
tateyama|JP|JP-12|34.9833|139.8667
taubate|BR|BR-SP|-23.0264|-45.5553
taunton|US|US-MA|41.9001|-71.0898
tauranga|NZ|NZ-BOP|-37.6861|176.1667
tautii magheraus|RO|RO-MM|47.65|23.4833
tawau|MY|MY-12|4.2448|117.8912
taylorville|US|US-IL|39.5489|-89.2945
taylor|US|US-AZ|34.465|-110.0912
taylor|US|US-TX|30.5708|-97.4094
taza|MA|MA-03|34.21|-4.01
tbilisi|GE|GE-TB|41.6914|44.8341
tchibanga|GA|GA-5|-2.9332|10.9818
tefe|BR|BR-AM|-3.3684|-64.7205
tegucigalpa|HN|HN-FM|14.0818|-87.2068
tehachapi|US|US-CA|35.1322|-118.449
tehran|IR|IR-23|35.6944|51.4215
tekamah|US|US-NE|41.7783|-96.2211
tel aviv|IL|IL-M|32.0809|34.7806
tela|HN|HN-AT|15.7743|-87.4673
telluride|US|US-CO|37.9375|-107.8123
temixco|MX|MX-MOR|18.8458|-99.2237
temple|US|US-TX|31.0982|-97.3428
temuco|CL|CL-AR|-38.7363|-72.5974
tenerife|ES|ES-CN|28.4682|-16.2546
tennant creek|AU|AU-NT|-19.6497|134.1915
tepic|MX|MX-NAY|21.5073|-104.8933
teresina|BR|BR-PI|-5.0892|-42.8019
termas de rio hondo|AR|AR-G|-27.4936|-64.8597
termez|UZ|UZ-SU|37.2242|67.2783
terrace|CA|CA-BC|54.5163|-128.6034
terre haute|US|US-IN|39.4667|-87.4139
terrell|US|US-TX|32.736|-96.2753
teruel|ES|ES-AR|40.3456|-1.1065
tete|MZ|MZ-T|-16.1564|33.5867
tetouan|MA|MA-01|35.5784|-5.3684
texarkana|US|US-AR|33.4418|-94.0377
tezu|IN|IN-AR|27.9126|96.1288
thakhek|LA|LA-KH|17.4103|104.8307
the pas|CA|CA-MB|53.8216|-101.2449
the valley|AI|AI-U-A|18.217|-63.0578
thedford|US|US-NE|41.9783|-100.5762
thermopolis|US|US-WY|43.6461|-108.212
thessaloniki|GR|GR-B|40.6407|22.9349
thief river falls|US|US-MN|48.1191|-96.1811
thirsk|GB|GB-ENG|54.233|-1.3441
thiruvananthapuram|IN|IN-KL|8.4855|76.9492
thise|FR|FR-BFC|47.2849|6.0813
thisted|DK|DK-81|56.9552|8.6949
thohoyandou|ZA|ZA-LP|-22.9456|30.485
thomaston|US|US-GA|32.8882|-84.3266
thomasville|US|US-GA|30.8366|-83.9788
thompson falls|US|US-MT|47.5949|-115.3383
thompson|CA|CA-MB|55.7435|-97.8558
thomson|US|US-GA|33.4707|-82.5046
three forks|US|US-MT|45.8924|-111.5522
three rivers|US|US-MI|41.9439|-85.6325
thuilley aux groseilles|FR|FR-GES|48.5744|5.9726
thunder bay|CA|CA-ON|48.382|-89.2502
tianjin|CN|CN-12|39.1422|117.1767
tiaret|DZ|DZ-14|35.371|1.317
tidjikja|MR|MR-09|18.5564|-11.4271
tienen|BE|BE-VBR|50.8075|4.9378
tifton|US|US-GA|31.4505|-83.5085
tijuana|MX|MX-BCN|32.5027|-117.0037
tiko|CM|CM-SW|4.075|9.3601
tikrit|IQ|IQ-SD|34.6158|43.6786
tiksi|RU|RU-SA|71.6908|128.8652
tillaberi|NE|NE-6|14.2071|1.4542
tillamook|US|US-OR|45.4564|-123.8455
timberlake|US|US-NC|37.3207|-79.2575
timbuktu|ML|ML-7|16.7735|-3.0074
timika|ID|ID-PT|-4.6141|136.6768
timimoun|DZ|DZ-54|29.2642|0.2358
timisoara|RO|RO-TM|45.7537|21.2257
timmins|CA|CA-ON|48.4669|-81.3331
tindouf|DZ|DZ-37|27.6711|-8.1474
tingo maria|PE|PE-HUC|-9.2953|-75.9957
tinum|MX|MX-YUC|20.7672|-88.392
tiputini|EC|EC-D|-0.7877|-75.5293
tiruchirappalli|IN|IN-TN|10.8155|78.6965
tirupati|IN|IN-AP|13.6355|79.4199
titusville|US|US-FL|28.6122|-80.8076
tivat|ME|ME-19|42.4362|18.6936
toamasina|MG|MG-A|-18.1492|49.4023
toblach|IT|IT-32|46.7288|12.2223
toccoa|US|US-GA|34.5773|-83.3324
tocumen|PA|PA-8|9.0894|-79.3831
tofino|CA|CA-BC|49.1531|-125.9074
togiak village|US|US-AK|59.0619|-160.3764
tokat|TR|TR-60|40.3139|36.5544
tokoname|JP|JP-23|34.8833|136.85
toksook bay|US|US-AK|60.5338|-165.1037
tokushima|JP|JP-36|34.0667|134.5667
tokyo|JP|JP-13|35.6895|139.6917
tok|US|US-AK|63.3367|-142.9856
tolanaro|MG|MG-U|-25.0325|46.9833
toledo|BR|BR-PR|-24.7136|-53.7431
toledo|US|US-OH|41.6639|-83.5552
toledo|US|US-WA|46.4398|-122.8468
toliara|MG|MG-U|-23.35|43.6667
toluca|MX|MX-MEX|19.2879|-99.6532
tomahawk|US|US-WI|45.4711|-89.7299
tomblaine|FR|FR-GES|48.6838|6.2162
tompkinsville|US|US-KY|36.7023|-85.6916
toms river|US|US-NJ|39.9537|-74.1979
tomsk|RU|RU-TOM|56.5005|84.9822
tonopah|US|US-NV|38.0672|-117.2301
tooele|US|US-UT|40.5308|-112.2983
toowoomba|AU|AU-QLD|-27.5606|151.9539
topeka|US|US-KS|39.0483|-95.678
torino|IT|IT-21|45.0705|7.6868
toronto|CA|CA-ON|43.6533|-79.3839
tororo|UG|UG-E|0.693|34.1809
torrance|US|US-CA|33.8359|-118.3406
torreon|MX|MX-COA|25.5439|-103.419
torrington|US|US-WY|42.0625|-104.1844
torsby|SE|SE-S|60.1353|13.0082
tottori|JP|JP-31|35.5|134.2333
touggourt|DZ|DZ-55|33.1108|6.07
tours|FR|FR-CVL|47.3948|0.704
toussus le noble|FR|FR-IDF|48.7493|2.1134
townsville|AU|AU-QLD|-19.2664|146.8057
toyama|JP|JP-16|36.7|137.2167
toyooka|JP|JP-28|35.5401|134.8204
tozeur|TN|TN-72|33.9197|8.1335
trabzon|TR|TR-61|41.005|39.7269
tracy|US|US-CA|37.7399|-121.4262
tracy|US|US-MN|44.2333|-95.6192
trang|TH|TH-92|7.5563|99.6114
trapani|IT|IT-82|38.0176|12.5362
traverse city|US|US-MI|44.7631|-85.6206
treinta y tres|UY|UY-TT|-33.231|-54.3858
tremuson|FR|FR-BRE|48.524|-2.8496
trenton|CA|CA-NS|45.6155|-62.6374
tres arroyos|AR|AR-B|-38.3769|-60.2756
treviso|IT|IT-34|45.6667|12.2416
trier|DE|DE-RP|49.7557|6.6394
trincomalee|LK|LK-5|8.5778|81.2289
trinidad|BO|BO-B|-14.8322|-64.9033
trinidad|US|US-CO|37.1695|-104.5005
tripoli|LY|LY-TB|32.8874|13.1873
trois rivieres|CA|CA-QC|46.3451|-72.5477
troitskoye|RU|RU-KHA|49.4413|136.5478
trollhattan|SE|SE-Q|58.2837|12.2886
tromso|NO|NO-55|69.6489|18.9551
trondheim|NO|NO-50|63.4305|10.3951
troy|US|US-AL|31.8088|-85.9699
troy|US|US-MI|42.6056|-83.1499
truckee|US|US-CA|39.328|-120.1832
trujillo|PE|PE-LAL|-8.116|-79.03
truth or consequences|US|US-NM|33.1284|-107.2528
tshabong|BW|BW-KG|-26.05|22.45
tshikapa|CD|CD-KS|-6.4162|20.8
tsuchiura|JP|JP-08|36.0905|140.2105
tsuiki|JP|JP-40|33.6731|131.0378
tsumeb|NA|NA-OT|-19.2484|17.7135
tsumkwe|NA|NA-OD|-19.5936|20.502
tsushima|JP|JP-42|34.2063|129.2908
tucson|US|US-AZ|32.2217|-110.9265
tucumcari|US|US-NM|35.1719|-103.7269
tucurui|BR|BR-PA|-3.7658|-49.6792
tuguegarao city|PH|PH-CAG|17.6158|121.7229
tuktoyaktuk|CA|CA-NT|69.4447|-133.0342
tulcan|EC|EC-C|0.8124|-77.7171
tullahoma|US|US-TN|35.362|-86.2094
tulln an der donau|AT|AT-3|48.3283|16.0586
tulsa|US|US-OK|36.154|-95.9928
tulum|MX|MX-ROO|20.2117|-87.4632
tumbes|PE|PE-TUM|-3.5559|-80.4426
tunica|US|US-MS|34.6846|-90.3829
tunis|TN|TN-11|36.819|10.1658
tunoshna|RU|RU-YAR|57.5459|40.1254
tupelo|US|US-MS|34.2581|-88.7046
turaif|SA|SA-08|31.6725|38.6637
turkmenabat|TM|TM-L|39.0733|63.5786
turkmenbasy|TM|TM-B|40.0222|52.9552
turku|FI|FI-19|60.4515|22.2687
tuscaloosa|US|US-AL|33.2098|-87.5692
tuxtla gutierrez|MX|MX-CHP|16.7536|-93.1158
tver|RU|RU-TVE|56.8584|35.9006
twentynine palms|US|US-CA|34.1356|-116.0542
twin falls|US|US-ID|42.563|-114.4609
two harbors|US|US-MN|47.0227|-91.6707
tyler|US|US-TX|32.3513|-95.3011
tyumen|RU|RU-TYU|57.1522|65.5272
tzaneen|ZA|ZA-LP|-23.8332|30.1635
uberaba|BR|BR-MG|-19.7483|-47.9319
uberlandia|BR|BR-MG|-18.9186|-48.2772
ube|JP|JP-35|33.9431|131.2511
ubon ratchathani|TH|TH-34|15.2384|104.8487
udaipur|IN|IN-RJ|24.5858|73.7135
uden|NL|NL-NB|51.6608|5.6194
udon thani|TH|TH-41|17.4157|102.7859
ufa|RU|RU-BA|54.7431|55.9678
uherske hradiste|CZ|CZ-ZL|49.0698|17.4597
uige|AO|AO-UIG|-7.6087|15.0613
ukhta|RU|RU-KO|63.569|53.6914
ukiah|US|US-CA|39.1502|-123.2078
ulaanbaatar|MN|MN-047|47.9077|106.8832
ulaanbaatar|MN|MN-1|47.9077|106.8832
ulan ude|RU|RU-BU|51.8265|107.5998
ulsan|KR|KR-31|35.5392|129.3124
ulundi|ZA|ZA-NL|-28.3352|31.4162
ulyanovsk|RU|RU-ULY|54.3282|48.3866
ulysses|US|US-KS|37.5814|-101.3552
umea|SE|SE-AC|63.8284|20.2597
umiujaq|CA|CA-QC|56.5531|-76.5495
unalakleet|US|US-AK|63.8731|-160.7881
unalaska|US|US-AK|53.8741|-166.5341
una|BR|BR-BA|-15.2933|-39.0753
union city|US|US-TN|36.4242|-89.057
union|US|US-SC|34.7154|-81.6237
universal city|US|US-TX|29.548|-98.2911
upernavik|GL|GL-AV|72.7836|-56.1493
upington|ZA|ZA-NC|-28.4478|21.2561
upland|US|US-CA|34.0975|-117.6484
uppsala|SE|SE-C|59.8588|17.6389
uralsk|KZ|KZ-ZAP|51.246|51.4256
urbana|US|US-OH|40.1084|-83.7524
urgench|UZ|UZ-XO|41.5518|60.6314
urmia|IR|IR-04|37.5527|45.0761
uruapan|MX|MX-MIC|19.4168|-102.0584
uruguaiana|BR|BR-RS|-29.7547|-57.0883
urumqi|CN|CN-65|43.801|87.6005
usak|TR|TR-64|38.6735|29.4058
ushuaia|AR|AR-V|-54.8108|-68.3159
usinsk|RU|RU-KO|66.0087|57.5305
ust kamenogorsk|KZ|KZ-VOS|49.9714|82.6059
ust kulom|RU|RU-KO|61.6875|53.6894
ustica|IT|IT-82|38.7099|13.1929
utqiagvik|US|US-AK|71.2906|-156.7887
utsunomiya|JP|JP-09|36.5667|139.8833
uummannaq|GL|GL-AV|70.6744|-52.1254
uvalde|US|US-TX|29.2097|-99.7862
uzhhorod|UA|UA-21|48.6242|22.2947
vaasa|FI|FI-12|63.096|21.6158
vacaville|US|US-CA|38.3566|-121.9877
vadodara|IN|IN-GJ|22.2994|73.2081
vadso|NO|NO-56|70.0735|29.7494
val dor|CA|CA-QC|48.0974|-77.7974
valdez|US|US-AK|61.1308|-146.3483
valdivia|CL|CL-LR|-39.8142|-73.2459
valdosta|US|US-GA|30.8333|-83.2803
valencia|ES|ES-VC|39.4739|-0.3797
valencia|VE|VE-G|10.1615|-68.0004
valentine|US|US-NE|42.8728|-100.551
valera|VE|VE-T|9.3178|-70.6036
valladolid|ES|ES-CL|41.6554|-4.7235
valledupar|CO|CO-CES|10.4654|-73.2531
vallegrande|BO|BO-S|-18.4889|-64.1083
vallenar|CL|CL-AT|-28.5762|-70.7594
valletta|MT|MT-25|35.8997|14.5148
valley city|US|US-ND|46.9233|-98.0031
valparaiso|US|US-FL|30.5169|-86.4822
valparaiso|US|US-IN|41.4731|-87.0611
valtournenche|IT|IT-23|45.8761|7.6243
van horn|US|US-TX|31.0403|-104.8307
van nuys|US|US-CA|34.1867|-118.449
van wert|US|US-OH|40.8695|-84.5841
vancouver|CA|CA-BC|49.2497|-123.1193
vancouver|US|US-WA|45.6387|-122.6615
vandalia|US|US-IL|38.9606|-89.0937
vanimo|PG|PG-SAN|-2.6837|141.302
van|TR|TR-65|38.4946|43.3832
varanasi|IN|IN-UP|25.3167|83.0104
varde|DK|DK-83|55.6211|8.4807
vardo|NO|NO-56|70.3705|31.1107
varna|BG|BG-03|43.2191|27.9102
vasco da gama|IN|IN-GA|15.3959|73.8157
vaxjo|SE|SE-G|56.8777|14.8091
velas|PT|PT-20|38.6818|-28.2091
velika gorica|HR|HR-01|45.7125|16.0756
velikiye luki|RU|RU-PSK|56.3406|30.5438
velizy villacoublay|FR|FR-IDF|48.782|2.194
vellore|IN|IN-TN|12.9184|79.1326
venezia|IT|IT-34|45.4371|12.3326
venice|US|US-FL|27.0998|-82.4543
ventspils|LV|LV-VEN|57.3949|21.5612
veracruz|MX|MX-VER|19.181|-96.1429
vereeniging|ZA|ZA-GT|-26.6731|27.9262
verin|ES|ES-GA|41.9415|-7.4381
vermillion|US|US-SD|42.7794|-96.9292
vernal|US|US-UT|40.4555|-109.5287
vero beach|US|US-FL|27.6386|-80.3973
versailles|US|US-OH|40.2226|-84.4844
vestmannaeyjar|IS|IS-8|63.4427|-20.2734
vicksburg|US|US-MS|32.3526|-90.8779
victoria falls|ZW|ZW-MN|-17.9328|25.8307
victoria|CA|CA-BC|48.4359|-123.3515
victoria|SC|SC-20|-4.62|55.455
victoria|US|US-TX|28.8053|-97.0036
victorville|US|US-CA|34.5361|-117.2912
vidalia|US|US-GA|32.2177|-82.4135
vidalia|US|US-LA|31.5654|-91.4259
vidsel|SE|SE-BD|65.8353|20.5191
vienna|AT|AT-9|48.2085|16.3721
vientiane|LA|LA-VT|17.9667|102.6
vieux fort|LC|LC-11|13.7167|-60.95
vigan city|PH|PH-ILS|17.5747|120.3869
vigo|ES|ES-GA|42.2328|-8.7226
viitasaari|FI|FI-08|63.0667|25.8667
vijayawada|IN|IN-AP|16.5075|80.6466
vila baleira|PT|PT-30|33.0592|-16.3337
vila franca de xira|PT|PT-11|38.9553|-8.9897
vila real|PT|PT-17|41.3001|-7.7432
vilanculo|MZ|MZ-I|-22|35.3167
vilhelmina|SE|SE-AC|64.6242|16.656
vilhena|BR|BR-RO|-12.7406|-60.1458
villa dolores|AR|AR-X|-31.945|-65.1903
villa gesell|AR|AR-B|-37.2639|-56.973
villa mercedes|AR|AR-D|-33.6757|-65.4578
villaguay|AR|AR-E|-31.8677|-59.027
villahermosa|MX|MX-TAB|17.9862|-92.9393
villamontes|BO|BO-T|-21.2623|-63.469
villanova dalbenga|IT|IT-42|44.0473|8.1434
villavicencio|CO|CO-MET|4.1324|-73.6256
vilnius|LT|LT-VL|54.6892|25.2798
vina del mar|CL|CL-VS|-33.0246|-71.5518
vinh|VN|VN-NC|18.6734|105.6923
vinton|US|US-IA|42.1686|-92.0235
virac|PH|PH-CAT|13.5848|124.2374
virginia beach|US|US-VA|36.8529|-75.978
viroqua|US|US-WI|43.5569|-90.8887
visakhapatnam|IN|IN-AP|17.6801|83.2016
visalia|US|US-CA|36.3302|-119.2921
visby|SE|SE-I|57.6409|18.296
vitebsk|BY|BY-VI|55.1904|30.2049
viterbo|IT|IT-62|42.4194|12.1056
vitoria|BR|BR-ES|-20.3194|-40.3378
vlissingen|NL|NL-ZL|51.4425|3.5736
vodochody|CZ|CZ-ST|50.2068|14.3978
vohemar|MG|MG-D|-13.35|50
voi|KE|KE-06|-3.396|38.5561
vojens|DK|DK-83|55.2464|9.306
volgograd|RU|RU-VGG|48.7138|44.4976
vologda|RU|RU-VLG|59.2239|39.884
vopnafjor ur|IS|IS-7|65.7566|-14.8278
vorkuta|RU|RU-KO|67.5087|64.0667
voronezh|RU|RU-VOR|51.6683|39.192
vredendal|ZA|ZA-WC|-31.6683|18.5012
vrsac|RS|RS-04|45.1167|21.3036
vryburg|ZA|ZA-NW|-26.9566|24.7284
vryheid|ZA|ZA-NL|-27.7695|30.7917
wabush|CA|CA-NL|52.9002|-66.8654
waco|US|US-TX|31.5493|-97.1467
wadena|US|US-MN|46.4425|-95.1361
wadesboro|US|US-NC|34.9682|-80.0767
wadi halfa|SD|SD-01|21.7958|31.3713
wadomari|JP|JP-46|27.3833|128.65
wagner|US|US-SD|43.0797|-98.2931
wahiawa|US|US-HI|21.5028|-158.0246
wahoo|US|US-NE|41.2114|-96.6203
wahpeton|US|US-ND|46.2652|-96.6059
waimea|US|US-HI|20.0232|-155.6729
wainwright|US|US-AK|70.6369|-160.0383
wajima|JP|JP-17|37.4046|136.8991
wajir|KE|KE-08|1.7471|40.0573
wakefield|US|US-VA|36.9682|-76.9897
wakkanai|JP|JP-01|45.4094|141.6739
walden|US|US-CO|40.7316|-106.2836
walhalla|US|US-ND|48.9233|-97.9181
walla walla|US|US-WA|46.0646|-118.343
wallingford|GB|GB-ENG|51.5998|-1.1248
walnut ridge|US|US-AR|36.0684|-90.9559
walsenburg|US|US-CO|37.6242|-104.7803
walterboro|US|US-SC|32.9052|-80.6668
walvis bay|NA|NA-ER|-22.9575|14.5053
wapakoneta|US|US-OH|40.5678|-84.1936
warner robins|US|US-GA|32.6157|-83.6266
warrensburg|US|US-MO|38.7628|-93.7361
warroad|US|US-MN|48.9053|-95.3144
warsaw|PL|PL-MZ|52.2298|21.0118
warsaw|US|US-IN|41.2381|-85.853
warsaw|US|US-MO|38.2431|-93.3819
warton|GB|GB-ENG|54.1472|-2.7643
waseca|US|US-MN|44.0777|-93.5074
washington court house|US|US-OH|39.5365|-83.4391
washington|US|US-DC|38.8951|-77.0364
washington|US|US-GA|33.7368|-82.7393
washington|US|US-IA|41.2992|-91.6929
washington|US|US-IN|38.6592|-87.1728
washington|US|US-MO|38.5581|-91.0121
washington|US|US-NC|35.5466|-77.0522
washington|US|US-PA|40.174|-80.2462
wasilla|US|US-AK|61.5809|-149.4415
waskaganish|CA|CA-QC|51.4833|-78.75
waterford|IE|IE-WD|52.2583|-7.1119
waterloo|US|US-IA|42.4928|-92.343
watertown|US|US-NY|43.9748|-75.9108
watertown|US|US-SD|44.8994|-97.1151
watertown|US|US-WI|43.1947|-88.729
waterville|US|US-ME|44.552|-69.6317
watford city|US|US-ND|47.8022|-103.2832
watonga|US|US-OK|35.8448|-98.4131
watson lake|CA|CA-YT|60.0635|-128.7089
watsonville|US|US-CA|36.9102|-121.7569
waukesha|US|US-WI|43.0117|-88.2315
waupaca|US|US-WI|44.358|-89.0859
wausau|US|US-WI|44.9591|-89.6301
wauseon|US|US-OH|41.5492|-84.1416
wautoma|US|US-WI|44.0747|-89.2879
waverly|US|US-OH|39.1267|-82.9855
wawa|CA|CA-ON|47.9888|-84.7741
waycross|US|US-GA|31.2137|-82.3557
wayne|US|US-NE|42.2306|-97.0178
wa|GH|GH-UW|10.0607|-2.5019
weatherford|US|US-OK|35.5262|-98.7076
weaverville|US|US-CA|40.731|-122.942
webster city|US|US-IA|42.4694|-93.816
weelde|BE|BE-VAN|51.4078|4.9925
weeze|DE|DE-NW|51.6268|6.1979
weipa|AU|AU-QLD|-12.6235|141.8788
welkom|ZA|ZA-FS|-27.9774|26.7351
wellington|NZ|NZ-WGN|-41.2866|174.7756
wellington|US|US-KS|37.2653|-97.3717
wellsboro|US|US-PA|41.7487|-77.3005
wellsville|US|US-NY|42.122|-77.9481
wenatchee|US|US-WA|47.4235|-120.3103
wendover|US|US-UT|40.7372|-114.0375
wenzhou|CN|CN-33|27.9994|120.6668
weslaco|US|US-TX|26.1595|-97.9908
wessling|DE|DE-BY|48.0745|11.2482
west bend|US|US-WI|43.4253|-88.1834
west branch|US|US-MI|44.2764|-84.2386
west chester|US|US-PA|39.961|-75.608
west end|BS|BS-WG|26.6871|-78.977
west island|CC|CC-U-A|-12.1568|96.8225
west lafayette|US|US-IN|40.4259|-86.9081
west memphis|US|US-AR|35.1465|-90.1845
west palm beach|US|US-FL|26.7153|-80.0534
west yellowstone|US|US-MT|44.6621|-111.1041
westerly|US|US-RI|41.3776|-71.8273
westfield|US|US-MA|42.1251|-72.7495
westhampton beach|US|US-NY|40.8032|-72.6145
westminster|US|US-MD|39.5754|-76.9958
wewak|PG|PG-ESW|-3.5496|143.6323
weyers cave|US|US-VA|38.2885|-78.9131
wharton|US|US-TX|29.3116|-96.1027
wheatland|US|US-WY|42.0541|-104.9529
wheeling|US|US-WV|40.064|-80.7209
white plains|US|US-NY|41.034|-73.7629
white sulphur springs|US|US-MT|46.5483|-110.9022
whitecourt|CA|CA-AB|54.1502|-115.6855
whitefield|US|US-NH|44.3731|-71.6101
whitehorse|CA|CA-YT|60.7161|-135.0537
whiteville|US|US-NC|34.3388|-78.7031
whyalla|AU|AU-SA|-33.0327|137.5648
wiarton|CA|CA-ON|44.7419|-81.1396
wichita falls|US|US-TX|33.9137|-98.4934
wichita|US|US-KS|37.6922|-97.3375
wick|GB|GB-SCT|58.4391|-3.0942
wiener neustadt|AT|AT-3|47.8049|16.232
wiesbaden|DE|DE-HE|50.086|8.2444
wildwood|US|US-NJ|38.9918|-74.8149
wiley ford|US|US-WV|39.6145|-78.775
willcox|US|US-AZ|32.2529|-109.832
willemstad|CW|CW-U-A|12.1225|-68.8864
williams lake|CA|CA-BC|52.1415|-122.1445
williamsburg|US|US-KY|36.7434|-84.1597
williamsburg|US|US-VA|37.2707|-76.7075
williamsport|US|US-PA|41.2412|-77.0011
williams|US|US-AZ|35.2495|-112.191
williamtown|AU|AU-NSW|-32.8064|151.8436
williston|US|US-FL|29.3875|-82.4468
williston|US|US-ND|48.147|-103.618
willmar|US|US-MN|45.1219|-95.0433
willoughby|US|US-OH|41.6398|-81.4065
willow|US|US-AK|61.7472|-150.0375
wilmington|US|US-DE|39.746|-75.5466
wilmington|US|US-NC|34.2356|-77.946
wilmington|US|US-OH|39.4453|-83.8285
winchester|US|US-TN|35.1859|-86.1122
winchester|US|US-VA|39.1857|-78.1633
winder|US|US-GA|33.9926|-83.7202
windhoek|NA|NA-KH|-22.5594|17.0832
windom|US|US-MN|43.8663|-95.1169
window rock|US|US-AZ|35.6806|-109.0526
windsor|CA|CA-ON|42.3001|-83.0165
wink|US|US-TX|31.7512|-103.1599
winnemucca|US|US-NV|40.973|-117.7357
winner|US|US-SD|43.3767|-99.859
winnipeg|CA|CA-MB|49.8844|-97.147
winnsboro|US|US-SC|34.3807|-81.0865
winona|US|US-MN|44.05|-91.6393
winslow|US|US-AZ|35.0242|-110.6974
winston salem|US|US-NC|36.0999|-80.2442
winter haven|US|US-FL|28.0222|-81.7329
wiscasset|US|US-ME|44.0029|-69.6656
wisconsin rapids|US|US-WI|44.3836|-89.8173
wise|US|US-VA|36.9759|-82.5757
witbank|ZA|ZA-MP|-25.8713|29.2332
wittmund|DE|DE-NI|53.5768|7.7757
wolf point|US|US-MT|48.0906|-105.6406
wonju|KR|KR-42|37.3514|127.9453
woodbury|US|US-GA|32.9837|-84.5827
woodruff|US|US-WI|45.8963|-89.699
woodward|US|US-OK|36.4337|-99.3904
wooster|US|US-OH|40.8052|-81.9365
worcester|US|US-MA|42.2626|-71.8023
worland|US|US-WY|44.0169|-107.9554
worthington|US|US-KY|38.5484|-82.7243
worthington|US|US-MN|43.62|-95.5964
wrangell|US|US-AK|56.4708|-132.3767
wrightstown|US|US-NJ|40.0362|-74.6179
wroclaw|PL|PL-DS|51.1029|17.0301
wuhan|CN|CN-42|30.5833|114.2667
xai xai|MZ|MZ-G|-25.0519|33.6442
xiamen|CN|CN-35|24.4798|118.0819
xian|CN|CN-61|34.2583|108.9286
yacuiba|BO|BO-T|-22.0164|-63.6775
yaizu|JP|JP-22|34.8688|138.3195
yakima|US|US-WA|46.6021|-120.5059
yakumo|JP|JP-01|42.2539|140.2692
yakushima|JP|JP-46|30.388|130.6492
yakutat|US|US-AK|59.5469|-139.7272
yakutsk|RU|RU-SA|62.0311|129.7229
yamoussoukro|CI|CI-YM|6.8206|-5.2767
yanan|CN|CN-61|36.5989|109.4917
yanbu|SA|SA-03|24.0895|38.0618
yangon|MM|MM-06|16.8053|96.1561
yankton|US|US-SD|42.8711|-97.3973
yantai|CN|CN-37|37.4765|121.4408
yaounde|CM|CM-CE|3.8667|11.5167
yao|JP|JP-27|34.6167|135.6
yaren|NR|NR-14|-0.5508|166.9252
yarmouth|CA|CA-NS|43.8335|-66.1156
yasuj|IR|IR-17|30.6682|51.588
yazd|IR|IR-21|31.8972|54.3675
yekaterinburg|RU|RU-SVE|56.8573|60.6153
yellowknife|CA|CA-NT|62.4541|-114.3725
yendi|GH|GH-NP|9.4427|-0.0099
yenisehir|TR|TR-16|40.2644|29.6531
yeniseysk|RU|RU-KYA|58.4507|92.1724
yeosu|KR|KR-46|34.7606|127.6622
yeovil|GB|GB-ENG|50.9416|-2.6321
yerevan|AM|AM-ER|40.1777|44.5126
yevlakh|AZ|AZ-YE|40.6183|47.1501
yinchuan|CN|CN-64|38.4681|106.2731
yokosuka|JP|JP-14|35.2836|139.6672
yola|NG|NG-AD|9.2084|12.4815
yonago|JP|JP-31|35.4333|133.3333
yonaguni|JP|JP-47|24.4667|123
yopal|CO|CO-CAS|5.3357|-72.3939
yorkton|CA|CA-SK|51.2167|-102.4677
york|US|US-NE|40.8681|-97.592
yoron|JP|JP-46|27.0487|128.4182
yoro|HN|HN-YO|15.1382|-87.1284
yoshinogari|JP|JP-41|33.3615|130.4048
yulara|AU|AU-NT|-25.2406|130.9889
yuma|US|US-AZ|32.7253|-114.6244
yuma|US|US-CO|40.1222|-102.7252
yurimaguas|PE|PE-LOR|-5.9018|-76.1223
yuzhno sakhalinsk|RU|RU-SAK|46.9543|142.7356
zabol|IR|IR-11|31.0306|61.4949
zabrat|AZ|AZ-BA|40.4775|49.9417
zacapa|GT|GT-ZA|14.9687|-89.5273
zacatecas|MX|MX-ZAC|22.7684|-102.5814
zadar|HR|HR-13|44.1158|15.2251
zagora|MA|MA-08|30.3324|-5.8384
zahedan|IR|IR-11|29.4963|60.8629
zakynthos|GR|GR-F|37.7802|20.8956
zambezi|ZM|ZM-06|-13.5432|23.1047
zamboanga|PH|PH-ZMC|6.9103|122.0739
zanesville|US|US-OH|39.9404|-82.0132
zangilan|AZ|AZ-ZAN|39.0837|46.6599
zanjan|IR|IR-19|36.6764|48.4963
zanzibar|TZ|TZ-07|-6.1639|39.1979
zapata|US|US-TX|26.9073|-99.2714
zapopan|MX|MX-JAL|20.7211|-103.3874
zaqatala|AZ|AZ-ZAQ|41.6316|46.6448
zaragoza|ES|ES-AR|41.6561|-0.8773
zaria|NG|NG-KD|11.1113|7.7227
zaventem|BE|BE-VBR|50.8837|4.473
zelienople|US|US-PA|40.7945|-80.1367
zell am see|AT|AT-5|47.3231|12.7984
zeltweg|AT|AT-6|47.1833|14.75
zemun|RS|RS-00|44.8458|20.4012
zephyrhills|US|US-FL|28.2336|-82.1812
zgornji brnik|SI|SI-012|46.239|14.4844
zhangjiajie|CN|CN-43|29.1294|110.4783
zhanjiang|CN|CN-44|21.2339|110.3875
zhengzhou|CN|CN-41|34.7578|113.6486
zhezkazgan|KZ|KZ-ULY|47.7941|67.7063
ziguinchor|SN|SN-ZG|12.568|-16.2733
zinder|NE|NE-7|13.8072|8.9881
zirchow|DE|DE-MV|53.8906|14.1393
ziro|IN|IN-AR|27.595|93.8385
zonguldak|TR|TR-67|41.4514|31.7931
zouerate|MR|MR-11|22.7354|-12.4713
zuni|US|US-NM|35.0725|-108.8506
zurich|CH|CH-ZH|47.3667|8.55
zweibrucken|DE|DE-RP|49.2469|7.3698`
const CITY_COORDS = (() => {
  const m = new Map()
  for (const line of CITY_COORDS_TEXT.split('\n')) {
    const p = line.split('|'), lon = Number(p.pop()), lat = Number(p.pop())
    m.set(p.join('|'), { lat, lon })
  }
  return m
})()

export const MAX_KM = 200
const metarUrl = icao => `https://aviationweather.gov/api/data/metar?ids=${encodeURIComponent(icao)}&format=json&taf=false&hours=4`

const fold = s => String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ß/g, 'ss').replace(/ł/g, 'l').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const words = (hay, needle) => needle !== '' && new RegExp(`(^| )${escape(needle)}( |$)`).test(hay)

const COUNTRY_ALIAS = { uk: 'GB', 'u k': 'GB', britain: 'GB', 'great britain': 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'northern ireland': 'GB', usa: 'US', 'u s': 'US', 'u s a': 'US', 'united states of america': 'US', america: 'US', uae: 'AE', 'united arab emirates': 'AE', 'south korea': 'KR', korea: 'KR', russia: 'RU', 'czech republic': 'CZ', czechia: 'CZ', holland: 'NL', 'the netherlands': 'NL', turkey: 'TR', turkiye: 'TR', vietnam: 'VN', 'hong kong': 'HK', macau: 'MO', macao: 'MO', taiwan: 'TW', 'ivory coast': 'CI', 'cape verde': 'CV', swaziland: 'SZ', burma: 'MM', laos: 'LA', syria: 'SY', iran: 'IR', moldova: 'MD', bolivia: 'BO', venezuela: 'VE', tanzania: 'TZ', 'saudi arabia': 'SA', 'the bahamas': 'BS', 'the gambia': 'GM' }
const pairs = s => Object.fromEntries(s.split('|').map(x => { const i = x.lastIndexOf(' '); return [x.slice(0, i), x.slice(i + 1)] }))
const US_STATES = pairs('alabama AL|alaska AK|arizona AZ|arkansas AR|california CA|colorado CO|connecticut CT|delaware DE|florida FL|georgia GA|hawaii HI|idaho ID|illinois IL|indiana IN|iowa IA|kansas KS|kentucky KY|louisiana LA|maine ME|maryland MD|massachusetts MA|michigan MI|minnesota MN|mississippi MS|missouri MO|montana MT|nebraska NE|nevada NV|new hampshire NH|new jersey NJ|new mexico NM|new york NY|north carolina NC|north dakota ND|ohio OH|oklahoma OK|oregon OR|pennsylvania PA|rhode island RI|south carolina SC|south dakota SD|tennessee TN|texas TX|utah UT|vermont VT|virginia VA|washington WA|west virginia WV|wisconsin WI|wyoming WY|district of columbia DC')
const CA_PROVINCES = pairs('ontario ON|quebec QC|british columbia BC|alberta AB|manitoba MB|saskatchewan SK|nova scotia NS|new brunswick NB|newfoundland and labrador NL|prince edward island PE|yukon YT|northwest territories NT|nunavut NU')
const GB_PARTS = { england: 'ENG', scotland: 'SCO', wales: 'WLS', 'northern ireland': 'NIR' }
let regionNames
try { regionNames = new Intl.DisplayNames(['en'], { type: 'region' }) } catch { regionNames = null }
const countryName = code => { if (!code) return ''; try { return regionNames?.of(code) ?? code } catch { return code } }
function regionName(country, region) {
  const part = region.includes('-') ? region.split('-')[1] : ''
  if (!part) return ''
  const map = country === 'US' ? US_STATES : country === 'CA' ? CA_PROVINCES : country === 'GB' ? GB_PARTS : null
  const key = map && Object.keys(map).find(k => map[k] === part)
  return key ? key.replace(/\b\w/g, c => c.toUpperCase()) : ''
}
function qualifierMatches(row, q) {
  const fq = fold(q), c = String(row.country || '').toUpperCase(), suffix = (String(row.region || '').split('-')[1] || '').toLowerCase()
  if (!fq) return true
  if (fq === c.toLowerCase()) return true
  if (fq === fold(countryName(c))) return true
  if (COUNTRY_ALIAS[fq] === c) return true
  if (suffix && fq === suffix) return true
  if (c === 'US' && US_STATES[fq] === suffix.toUpperCase()) return true
  if (c === 'CA' && CA_PROVINCES[fq] === suffix.toUpperCase()) return true
  if (c === 'GB' && GB_PARTS[fq] === suffix.toUpperCase()) return true
  return false
}

// "51.5074,-0.1278", "51.5074 N, 0.1278 W", "51.5074 0.1278". Null if the text is not a pair of coordinates.
export function coordsOf(text) {
  const s = String(text).trim().replace(/[°º]/g, ' ').replace(/\s+/g, ' ')
  let m = s.match(/^([+-]?\d+(?:\.\d+)?)\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)$/)
  if (m) { const lat = Number(m[1]), lon = Number(m[2]); return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null }
  m = s.match(/^(\d+(?:\.\d+)?)\s*([NS])\s*[,;\s]?\s*(\d+(?:\.\d+)?)\s*([EW])$/i)
  if (m) { const lat = Number(m[1]) * (m[2].toUpperCase() === 'S' ? -1 : 1), lon = Number(m[3]) * (m[4].toUpperCase() === 'W' ? -1 : 1); return lat <= 90 && lon <= 180 ? { lat, lon } : null }
  return null
}
const km = (a, b) => {
  const rad = x => x * Math.PI / 180, dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}
// MET Norway asks that coordinates be truncated to at most 4 decimals.
const coord4 = v => Math.trunc(v * 1e4) / 1e4
const TYPE_RANK = { large_airport: 0, medium_airport: 1, small_airport: 2, seaplane_base: 3, heliport: 4, balloonport: 5 }
// For a name that is also a smaller town elsewhere, the country the city is usually taken to mean. It only breaks ties
// between candidates for the same name; the station is still found in the station list above.
export const PREFERRED = Object.fromEntries('london GB|tokyo JP|karachi PK|paris FR|oxford GB|cambridge GB|birmingham GB|manchester GB|dublin IE|edinburgh GB|glasgow GB|cardiff GB|belfast GB|liverpool GB|leeds GB|bristol GB|newcastle GB|nottingham GB|sheffield GB|southampton GB|aberdeen GB|inverness GB|perth AU|melbourne AU|sydney AU|brisbane AU|adelaide AU|canberra AU|darwin AU|hobart AU|auckland NZ|wellington NZ|christchurch NZ|rome IT|milan IT|naples IT|turin IT|venice IT|florence IT|athens GR|thessaloniki GR|madrid ES|barcelona ES|valencia ES|seville ES|malaga ES|bilbao ES|lisbon PT|porto PT|brussels BE|antwerp BE|amsterdam NL|rotterdam NL|the hague NL|eindhoven NL|berlin DE|munich DE|frankfurt DE|hamburg DE|cologne DE|dusseldorf DE|stuttgart DE|leipzig DE|dresden DE|hanover DE|nuremberg DE|vienna AT|salzburg AT|innsbruck AT|zurich CH|geneva CH|basel CH|bern CH|stockholm SE|gothenburg SE|malmo SE|oslo NO|bergen NO|trondheim NO|stavanger NO|copenhagen DK|aarhus DK|helsinki FI|tampere FI|reykjavik IS|warsaw PL|krakow PL|gdansk PL|wroclaw PL|poznan PL|prague CZ|brno CZ|budapest HU|bucharest RO|sofia BG|belgrade RS|zagreb HR|ljubljana SI|sarajevo BA|skopje MK|tirana AL|tallinn EE|riga LV|vilnius LT|kyiv UA|kiev UA|lviv UA|odesa UA|minsk BY|moscow RU|saint petersburg RU|st petersburg RU|novosibirsk RU|yekaterinburg RU|istanbul TR|ankara TR|izmir TR|antalya TR|dubai AE|abu dhabi AE|sharjah AE|doha QA|riyadh SA|jeddah SA|dammam SA|mecca SA|medina SA|kuwait city KW|manama BH|muscat OM|tehran IR|mashhad IR|isfahan IR|baghdad IQ|basra IQ|erbil IQ|jerusalem IL|tel aviv IL|haifa IL|beirut LB|amman JO|aqaba JO|damascus SY|aleppo SY|sanaa YE|aden YE|cairo EG|alexandria EG|giza EG|luxor EG|casablanca MA|rabat MA|marrakesh MA|tangier MA|tunis TN|algiers DZ|oran DZ|tripoli LY|benghazi LY|khartoum SD|addis ababa ET|nairobi KE|mombasa KE|kampala UG|kigali RW|dar es salaam TZ|zanzibar TZ|lagos NG|abuja NG|kano NG|accra GH|kumasi GH|abidjan CI|dakar SN|bamako ML|niamey NE|ouagadougou BF|conakry GN|freetown SL|monrovia LR|lome TG|cotonou BJ|yaounde CM|douala CM|libreville GA|kinshasa CD|luanda AO|harare ZW|bulawayo ZW|lusaka ZM|maputo MZ|windhoek NA|gaborone BW|antananarivo MG|johannesburg ZA|cape town ZA|durban ZA|pretoria ZA|mumbai IN|delhi IN|new delhi IN|bangalore IN|bengaluru IN|chennai IN|kolkata IN|hyderabad IN|ahmedabad IN|pune IN|jaipur IN|lucknow IN|kochi IN|goa IN|lahore PK|islamabad PK|rawalpindi PK|faisalabad PK|peshawar PK|quetta PK|multan PK|dhaka BD|chittagong BD|colombo LK|kathmandu NP|thimphu BT|kabul AF|kandahar AF|tashkent UZ|samarkand UZ|almaty KZ|astana KZ|bishkek KG|dushanbe TJ|ashgabat TM|baku AZ|tbilisi GE|yerevan AM|bangkok TH|phuket TH|chiang mai TH|hanoi VN|ho chi minh city VN|saigon VN|da nang VN|manila PH|cebu PH|davao PH|jakarta ID|bali ID|denpasar ID|surabaya ID|medan ID|kuala lumpur MY|penang MY|johor bahru MY|singapore SG|bandar seri begawan BN|hong kong HK|macau MO|taipei TW|kaohsiung TW|beijing CN|shanghai CN|guangzhou CN|shenzhen CN|chengdu CN|chongqing CN|hangzhou CN|wuhan CN|xian CN|nanjing CN|tianjin CN|shenyang CN|harbin CN|qingdao CN|dalian CN|xiamen CN|kunming CN|changsha CN|urumqi CN|lhasa CN|seoul KR|busan KR|incheon KR|jeju KR|daegu KR|osaka JP|kyoto JP|nagoya JP|sapporo JP|fukuoka JP|sendai JP|hiroshima JP|okinawa JP|naha JP|kobe JP|yokohama JP|kanazawa JP|nagasaki JP|kumamoto JP|kagoshima JP|mexico city MX|guadalajara MX|monterrey MX|cancun MX|tijuana MX|puebla MX|merida MX|sao paulo BR|rio de janeiro BR|brasilia BR|salvador BR|fortaleza BR|belo horizonte BR|manaus BR|curitiba BR|recife BR|porto alegre BR|buenos aires AR|cordoba AR|rosario AR|mendoza AR|santiago CL|valparaiso CL|lima PE|cusco PE|bogota CO|medellin CO|cali CO|cartagena CO|quito EC|guayaquil EC|caracas VE|maracaibo VE|montevideo UY|asuncion PY|la paz BO|santa cruz BO|havana CU|santo domingo DO|santiago de los caballeros DO|san juan PR|kingston JM|port-au-prince HT|guatemala city GT|san salvador SV|tegucigalpa HN|managua NI|san jose CR|panama city PA|port of spain TT|nassau BS|hamilton BM|bridgetown BB|willemstad CW|oranjestad AW|george town KY|new york US|los angeles US|chicago US|houston US|phoenix US|philadelphia US|san antonio US|san diego US|dallas US|san francisco US|austin US|seattle US|denver US|washington US|boston US|atlanta US|miami US|orlando US|las vegas US|portland US|detroit US|minneapolis US|baltimore US|st louis US|tampa US|pittsburgh US|cincinnati US|kansas city US|salt lake city US|new orleans US|honolulu US|anchorage US|toronto CA|vancouver CA|montreal CA|ottawa CA|calgary CA|edmonton CA|winnipeg CA|quebec city CA|halifax CA|victoria CA|saskatoon CA|regina CA'.split('|').map(s => { const i = s.lastIndexOf(' '); return [s.slice(0, i), s.slice(i + 1)] }))

// Common big-city aliases and nicknames, folded to the city name used in the station list.
export const CITY_ALIASES = Object.freeze({
  'new york city': 'new york', 'nyc': 'new york', 'the big apple': 'new york', 'big apple': 'new york',
  'la': 'los angeles', 'l a': 'los angeles',
  'sf': 'san francisco', 'san fran': 'san francisco', 'frisco': 'san francisco',
  'dc': 'washington', 'washington dc': 'washington', 'washington d c': 'washington', 'd c': 'washington',
  'philly': 'philadelphia', 'vegas': 'las vegas', 'sin city': 'las vegas',
  'chi town': 'chicago', 'chitown': 'chicago', 'windy city': 'chicago',
  'nola': 'new orleans', 'big easy': 'new orleans',
  'atl': 'atlanta', 'hotlanta': 'atlanta', 'h town': 'houston', 'space city': 'houston',
  'motor city': 'detroit', 'beantown': 'boston', 'bean town': 'boston',
  'hk': 'hong kong', 'hongkong': 'hong kong', 'bombay': 'mumbai', 'calcutta': 'kolkata', 'madras': 'chennai',
  'peking': 'beijing', 'saigon': 'ho chi minh city', 'cdmx': 'mexico city', 'rio': 'rio de janeiro',
  'st petersburg': 'saint petersburg', 'st louis': 'st louis', 'bangalore': 'bengaluru'
})
const ALIAS_OF = (() => {
  const m = new Map()
  for (const [alias, city] of Object.entries(CITY_ALIASES)) { const list = m.get(city) ?? []; list.push(alias); m.set(city, list) }
  return m
})()
// The station-list form of a place name: an explicit alias, or a trailing "City" dropped when no alias is listed.
export const canonCity = s => {
  const f = fold(s)
  return CITY_ALIASES[f] ?? (f.endsWith(' city') ? f.slice(0, -5).trim() : f)
}

const comma = s => s.trim().replace(/\s+/g, ' ')
const shortCity = s => String(s || '').split(/[(,]/)[0].trim()
const label = s => `${shortCity(s.city) || s.name}, ${countryName(s.country)}`

function resolve(loc) {
  const text = comma(loc)
  const coords = coordsOf(text)
  if (coords) {
    const near = STATIONS.list.map(s => ({ s, d: km(coords, s) })).sort((a, b) => a.d - b.d)
    if (!near.length || near[0].d > MAX_KM) {
      return { fault: unknown(`The nearest reporting METAR station to ${text} is ${near.length ? `${near[0].s.name} (${near[0].s.icao}), about ${Math.round(near[0].d)} km away, which is beyond the ${MAX_KM} km search radius` : 'none'}; no station is near enough to give its temperature.`, [`a METAR station within ${MAX_KM} km of ${text}`]) }
    }
    return { kind: 'coords', model: { lat: coord4(coords.lat), lon: coord4(coords.lon) }, station: near[0].s, fallbacks: near.slice(1, 4).filter(x => x.d <= MAX_KM).map(x => x.s), place: text, distance_km: Math.round(near[0].d * 10) / 10, also: [] }
  }

  if (/^[+-]?\d+(?:\.\d+)?\s*[,;\s]\s*[+-]?\d+(?:\.\d+)?$/.test(text)) return { fault: invalid(`${text} is not a valid latitude,longitude pair: latitude runs from -90 to 90 and longitude from -180 to 180.`, ['valid coordinates']) }
  const stationOfCode = code => !/^[A-Z]{3,4}$/.test(code ?? '') ? null : code.length === 4 ? STATIONS.byIcao.get(code) ?? null : STATIONS.byIata.get(code) ?? null
  // Only an upper-case code is an airport or station code: "KOBE" is Okeechobee, but "Kobe" is the city in Japan.
  if (/^[A-Z]{3,4}$/.test(text)) {
    const s = stationOfCode(text)
    if (s) return { kind: 'station', station: s, place: label(s), distance_km: 0, also: [] }
  }

  // "City, region or country", also "City in region".
  let name = text, qualifier = null
  const byComma = text.match(/^(.+?),\s*(.+)$/)
  if (byComma) { name = byComma[1]; qualifier = byComma[2] }
  else {
    const inn = text.match(/^(.+?)\s+in\s+(.+)$/i)
    if (inn) {
      const q = fold(inn[2]), looksRegion = Object.values(COUNTRY_ALIAS).includes(q.toUpperCase()) || Object.keys(COUNTRY_ALIAS).includes(q) || Object.keys(US_STATES).includes(q) || Object.keys(CA_PROVINCES).includes(q) || /^[a-z]{2,3}$/.test(q) || ['united', 'kingdom', 'states', 'republic', 'islands'].some(w => q.split(' ').includes(w))
      if (looksRegion) { name = inn[1]; qualifier = inn[2] }
    }
  }
  const folded = fold(name)
  if (!folded) return { fault: unknown(`"${loc}" is not a place name that can be looked up.`, ['a place name, airport code or latitude,longitude']) }
  let norm = CITY_ALIASES[folded] ?? folded
  const search = n => {
    const found = []
    for (const s of STATIONS.list) {
      if (qualifier && !qualifierMatches(s, qualifier)) continue
      const city = fold(s.city), nm = fold(s.name)
      const hit = city === n || city.startsWith(n + ' ') ? 3 : nm === n || nm.startsWith(n + ' ') || words(nm, n) ? 2 : 0
      if (hit) found.push({ s, hit })
    }
    return found
  }
  let cands = search(norm)
  // "New York City", "Tokyo City": if the full wording matches nothing, drop the trailing "City".
  if (!cands.length && norm.endsWith(' city')) {
    const bare = norm.slice(0, -5).trim()
    if (bare) { const alt = search(bare); if (alt.length) { norm = bare; cands = alt } }
  }
  if (!cands.length) {
    // A station or airport code in brackets or at the end: "London (LHR)", "Heathrow EGLL" (upper-case codes only).
    for (const code of [text.match(/\(([A-Z]{3,4})\)\s*$/)?.[1], text.match(/\s+([A-Z]{3,4})$/)?.[1]].filter(Boolean)) {
      const s = stationOfCode(code)
      if (s) return { kind: 'station', station: s, place: label(s), distance_km: 0, also: [] }
    }
    return { fault: unknown(`No airport with a reporting METAR station was found for "${loc}"${qualifier ? ` in ${qualifier}` : ''}, so its temperature cannot be determined.`, [`a place with a METAR station${qualifier ? ` in ${qualifier}` : ''}`]) }
  }
  const pref = PREFERRED[norm]
  const rank = c => [pref && c.s.country === pref ? 1 : 0, c.hit, -(TYPE_RANK[c.s.type] ?? 8), c.s.scheduled ? 1 : 0, -c.s.priority, c.s.iata ? 1 : 0, -c.s.name.length, c.s.icao]
  const better = (x, y) => { for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return typeof x[i] === 'string' ? x[i] < y[i] : x[i] > y[i]; return false }
  cands.sort((x, y) => better(rank(x), rank(y)) ? -1 : better(rank(y), rank(x)) ? 1 : 0)
  const top = cands[0].s

  // Other distinct places that share the name exactly (another country, state or province), named by region so
  // same-country namesakes (Portland, Oregon and Portland, Maine) are told apart. Never another station of the same place.
  const others = [], seenOther = new Set()
  if (!qualifier) for (const { s, hit } of cands) {
    const sc = shortCity(s.city), fsc = fold(sc)
    if (hit !== 3 || fsc !== norm || s.country === top.country && s.region === top.region) continue
    const k = `${s.country}|${s.region}|${fsc}`
    if (seenOther.has(k)) continue
    seenOther.add(k)
    others.push({ city: sc, country: s.country, country_name: countryName(s.country), region: regionName(s.country, s.region), code: s.icao })
    if (others.length >= 20) break
  }
  const sameCountry = others.filter(o => o.country === top.country), otherCountry = others.filter(o => o.country !== top.country)
  const also = [...sameCountry.slice(0, 2), ...otherCountry, ...sameCountry.slice(2)].slice(0, 3)
  const chosen = cands[0]
  // If the chosen station has no current report, another station of the same city and state/province is tried in order;
  // a namesake in another state or country is never used as a fallback.
  const samePlace = c => c.s.country === top.country && c.s.region === top.region && fold(shortCity(c.s.city)) === fold(shortCity(top.city))
  const fallbacks = cands.filter((c, i) => i > 0 && samePlace(c)).slice(0, 3).map(c => c.s)
  const shown = chosen.hit === 3 ? shortCity(top.city) : name === name.toLowerCase() || name === name.toUpperCase() ? name.replace(/(^|[\s-])\p{L}/gu, c => c.toUpperCase()) : name.trim()
  // A city name is led by the MET Norway model at the city centre when coordinates for it are known; an airport name
  // (matched on the airport's name, not its city) stays led by the station observation.
  const city = chosen.hit === 3 ? CITY_COORDS.get(`${fold(shortCity(top.city))}|${top.country}|${top.region}`) ?? null : null
  return { kind: city ? 'city' : 'station', model: city, station: top, fallbacks, place: `${shown}, ${countryName(top.country)}`, distance_km: 0, also }
}

async function latestMetar(icao) {
  const url = metarUrl(icao)
  let last
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'pilot-miner/0.1' }, signal: AbortSignal.timeout(15000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const body = await res.text()
      if (!body.trim()) return null
      let list
      try { list = JSON.parse(body) } catch { throw new Error('the reply is not JSON') }
      if (!Array.isArray(list)) return null
      const own = list.filter(r => r && String(r.icaoId ?? '').toUpperCase() === icao && Number.isFinite(Number(r.obsTime)))
      if (!own.length) return null
      own.sort((x, y) => Number(y.obsTime) - Number(x.obsTime))
      return own[0]
    } catch (e) { last = e }
  }
  throw new SourceError(`${new URL(url).host}: ${last.message}`)
}

const MET_UA = 'pinpoint-temperature/1.0 https://miners.gudman.xyz'
// Locationforecast asks that identical requests be no more often than every 3 hours outside the Nordic region (30 min
// inside it); 3 hours satisfies both, and the response's Expires header is respected when it is later. Coordinates are
// truncated to 4 decimals before the request, as MET Norway's terms require.
const MET_TTL_MS = 3 * 60 * 60 * 1000
const MET_MAX_CACHE = 500
const metCache = new Map()
export function clearModelCache() { metCache.clear() }
const metUrl = (lat, lon) => `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lon}`
const metExpiry = (headers, now) => {
  const base = now + MET_TTL_MS
  const exp = Date.parse(headers?.get?.('expires') ?? '')
  return Number.isFinite(exp) && exp > base ? exp : base
}

// The current-hour air temperature from a Locationforecast 2.0 reply: the entry at the start of the current UTC hour,
// else the latest entry before it, else the first entry after it.
export function modelAtHour(body, nowMs = Date.now()) {
  const series = body?.properties?.timeseries
  if (!Array.isArray(series)) return null
  const hour = Math.floor(nowMs / 3600000) * 3600000
  let pick = null, pickKey = Infinity
  for (const entry of series) {
    const t = Date.parse(entry?.time)
    const v = entry?.data?.instant?.details?.air_temperature
    if (!Number.isFinite(t) || typeof v !== 'number' || !Number.isFinite(v) || v < -90 || v > 70) continue
    const key = t <= hour ? hour - t : 1e12 + (t - hour)
    if (key < pickKey) {
      pickKey = key
      pick = { temp: v === 0 ? 0 : v, time: new Date(t).toISOString(), updated_at: body.properties?.meta?.updated_at ?? null }
    }
    if (key === 0) break
  }
  return pick
}

// Keep only the fields modelAtHour needs, so the cached forecast can be re-read at the current hour on every request.
function slimForecast(body) {
  const series = body?.properties?.timeseries
  if (!Array.isArray(series)) return { properties: { meta: { updated_at: body?.properties?.meta?.updated_at ?? null }, timeseries: [] } }
  return {
    properties: {
      meta: { updated_at: body.properties?.meta?.updated_at ?? null },
      timeseries: series.map(entry => ({ time: entry?.time, data: { instant: { details: { air_temperature: entry?.data?.instant?.details?.air_temperature } } } }))
    }
  }
}

function forecastAt(entry, now) {
  const model = modelAtHour(entry.body, now)
  if (!model) throw new SourceError('api.met.no: the reply has no current-hour air temperature')
  if (entry.warning) model.warning = entry.warning
  return model
}

async function locationForecast(lat, lon) {
  const key = `${lat},${lon}`
  const now = Date.now()
  const cached = metCache.get(key)
  if (cached && now < cached.expiresAt) return forecastAt(cached, now)
  const headers = { accept: 'application/json', 'user-agent': MET_UA }
  if (cached?.lastModified) headers['if-modified-since'] = cached.lastModified
  let res
  try {
    res = await fetch(metUrl(lat, lon), { headers, signal: AbortSignal.timeout(15000) })
  } catch (e) { throw new SourceError(`api.met.no: ${e.message}`) }
  if (res.status === 304 && cached) {
    cached.expiresAt = metExpiry(res.headers, now)
    const lm = res.headers.get('last-modified')
    if (lm) cached.lastModified = lm
    return forecastAt(cached, now)
  }
  if (!res.ok) throw new SourceError(`api.met.no: HTTP ${res.status}`)
  let body
  try { body = JSON.parse(await res.text()) } catch { throw new SourceError('api.met.no: the reply is not JSON') }
  const warning = res.status === 203 ? 'MET Norway marks this API version as deprecated (HTTP 203)' : null
  const entry = { body: slimForecast(body), warning, lastModified: res.headers.get('last-modified'), expiresAt: metExpiry(res.headers, now) }
  const model = forecastAt(entry, now)
  if (!metCache.has(key) && metCache.size >= MET_MAX_CACHE) metCache.delete(metCache.keys().next().value)
  metCache.set(key, entry)
  return model
}

// The chosen station first; if it has no current report, the next nearest stations of the same place.
async function observeStation(found) {
  let blank = null
  for (const candidate of [found.station, ...(found.fallbacks ?? [])]) {
    const report = await latestMetar(candidate.icao)
    if (!report) continue
    const value = tempOfText(report)
    if (value === null) { blank ??= candidate; continue }
    if (value < -90 || value > 60) continue
    return { station: candidate, metar: report, temp: value }
  }
  return { blank }
}

const satisfies = ({ figure, compare }, real) => {
  if (compare === 'above') return real > figure
  if (compare === 'at_least') return real >= figure
  if (compare === 'below') return real < figure
  if (compare === 'at_most') return real <= figure
  return Math.abs(figure - real) <= 1e-12 * Math.abs(real)
}

export const fields = ['temperature_c', 'temperature_kind', 'model_temperature_c', 'model_temperature_kind', 'station_temperature_c', 'station_temperature_kind', 'station', 'station_name', 'place', 'observed_at', 'station_distance_km', 'model_latitude', 'model_longitude', 'model_at', 'model_updated_at']

const text = x => typeof x === 'number' && Number.isFinite(x) ? String(x) : typeof x === 'string' && x.trim() ? x.trim() : null
export function direct(b) {
  const location = text(b.location); if (!location) return null
  const query = text(b.query)
  return { topic: 'temperature', locations: [location.length > 300 ? location.slice(0, 301) : location], claim: null, note: query && query !== location ? ' Only the location field was used here, not the question sent beside it.' : '' }
}

export function tempOfText(metar) {
  if (metar?.temp === null || metar?.temp === undefined || metar.temp === '') return null
  const n = Number(metar.temp)
  return Number.isFinite(n) ? (n === 0 ? 0 : n) : null
}
// The temperature group of a raw METAR ("10/07", "M05/M08", "M00/M02"), as a second reading of the report.
export function tempOfRaw(raw) {
  const m = String(raw ?? '').match(/(?:^|\s)(M?\d\d)\/(M?\d\d)(?:\s|$)/)
  if (!m) return null
  const v = s => (s.startsWith('M') ? -1 : 1) * Number(s.replace(/^M/, ''))
  return v(m[1]) || 0
}

const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`

async function run({ topic, locations, claim, note = '' }) {
  if (topic === 'other') return invalid('This service gives the current air temperature at a place from MET Norway model estimates and airport weather reports (METAR); the question is about something else.')
  const locs = [...new Set(locations.map(s => s.trim()).filter(Boolean))]
  if (!locs.length) return unknown('No place was named, so no temperature was looked up.', ['the place name or latitude,longitude'])
  if (locs.length > 1) return unknown(`The question names ${locs.length} places (${locs.join('; ')}); ask about one place at a time.`, ['one place'])
  const loc = locs[0]
  try {
    const found = resolve(loc)
    if (found.fault) return found.fault
    const stationP = observeStation(found).then(r => ({ ok: true, ...r }), e => { if (e instanceof SourceError) return { ok: false, error: e }; throw e })
    const modelP = found.model
      ? locationForecast(found.model.lat, found.model.lon).then(m => ({ ok: true, m }), e => { if (e instanceof SourceError) return { ok: false, error: e }; throw e })
      : Promise.resolve(null)
    const [obs, model] = await Promise.all([stationP, modelP])

    if (model?.ok) {
      const m = model.m, lat = found.model.lat, lon = found.model.lon
      const modelAt = new Date(m.time).toISOString()
      const station = obs.ok && obs.metar ? obs : null
      const observed = station ? new Date(Number(station.metar.obsTime) * 1000).toISOString() : null
      const distKm = station ? Math.round(km(found.model, station.station) * 10) / 10 : null
      const where = found.kind === 'city' ? `the city centre (${lat}, ${lon})` : `the coordinates ${lat}, ${lon}`
      const lead = claim ? judge(claim, m.temp, 0) : ''
      let body = `${lead}${m.temp} degrees Celsius is the current air temperature in ${found.place}, a model estimate from MET Norway's locationforecast for ${where} at ${modelAt}.`
      if (station) {
        const dist = distKm > 0.5 ? `, about ${Math.round(distKm)} km from ${found.kind === 'city' ? 'the city centre' : 'the place'}` : ''
        body += ` The nearest airport station, ${station.station.name} (${station.station.icao}), observed ${station.temp} degrees Celsius at ${observed}${dist}.`
        if (claim && satisfies(claim, m.temp) !== satisfies(claim, station.temp)) body += ` The model estimate (${m.temp} degrees Celsius) and the station observation (${station.temp} degrees Celsius) disagree across the stated figure of ${claim.figure} degrees Celsius; the verdict follows the leading model estimate.`
      } else if (!obs.ok) {
        body += ` No airport station observation is given because the station source could not be read just now (${obs.error.message}).`
      } else {
        body += ` No recent airport station observation was available from ${found.station.name} (${found.station.icao})${obs.blank ? ', whose latest METAR does not give a temperature' : ''}.`
      }
      const others = found.also.length ? ` The name also fits ${list(found.also.map(o => `${o.city}${o.region ? `, ${o.region}` : ''}, ${o.country_name} (${o.code})`))}; ${found.place} (${found.station.icao}) was taken.` : ''
      const credit = found.kind === 'city' ? 'Model data from MET Norway (https://www.met.no, CC BY 4.0); city-centre coordinates from GeoNames (CC BY 4.0).' : 'Model data from MET Norway (https://www.met.no, CC BY 4.0).'
      body += `${others} ${credit}${m.warning ? ` ${m.warning}.` : ''}${note}`
      return answered(
        body,
        {
          temperature_c: m.temp, temperature_kind: 'model_estimate',
          model_temperature_c: m.temp, model_temperature_kind: 'model_estimate',
          station_temperature_c: station ? station.temp : null, station_temperature_kind: station ? 'station_observation' : null,
          station: station ? station.station.icao : null, station_name: station ? station.station.name : null,
          place: found.place, observed_at: observed, station_distance_km: distKm,
          model_latitude: lat, model_longitude: lon, model_at: modelAt, model_updated_at: m.updated_at ?? null
        },
        modelAt,
        `MET Norway locationforecast 2.0 via api.met.no (data from MET Norway, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/)${found.kind === 'city' ? '; city-centre coordinates from GeoNames (CC BY 4.0)' : ''}; airport station METAR from NOAA/NWS Aviation Weather Center for ${station ? station.station.icao : found.station.icao} via aviationweather.gov (public domain); place mapped to the station with a built-in list from the OurAirports airport list (public domain) and the Aviation Weather Center station list (public domain)`
      )
    }

    // MET Norway was not used (airport name or code, or no city coordinates) or could not be read: answer from the station as before.
    if (!obs.ok) throw obs.error
    if (!obs.metar) {
      if (obs.blank) return unknown(`The latest METAR from ${obs.blank.icao} (${obs.blank.name}) does not give a temperature, so it cannot be determined.`, [`a temperature in the METAR report from ${obs.blank.icao}`])
      const tried = [found.station, ...(found.fallbacks ?? [])].map(x => `${x.icao} (${x.name})`)
      return unknown(`No METAR report was issued in the last 4 hours by ${tried.length === 1 ? tried[0] : `any of ${list(tried)}`}, so a current temperature is not available.`, [`a recent METAR report from ${found.station.icao}`])
    }
    const s = obs.station, metar = obs.metar, temp = obs.temp
    const observed = new Date(Number(metar.obsTime) * 1000).toISOString()
    const dist = found.distance_km > 0.5 ? `, about ${Math.round(found.distance_km)} km from the place` : ''
    const lead = claim ? judge(claim, temp, 0) : ''
    const others = found.also.length ? ` The name also fits ${list(found.also.map(o => `${o.city}${o.region ? `, ${o.region}` : ''}, ${o.country_name} (${o.code})`))}; ${found.place} (${s.icao}) was taken.` : ''
    return answered(
      `${lead}${temp} degrees Celsius is the current air temperature in ${found.place} at ${s.name} (${s.icao}), observed at ${observed}${dist}.${others}${note}`,
      {
        temperature_c: temp, temperature_kind: 'station_observation',
        model_temperature_c: null, model_temperature_kind: null,
        station_temperature_c: temp, station_temperature_kind: 'station_observation',
        station: s.icao, station_name: s.name, place: found.place, observed_at: observed, station_distance_km: Math.round(found.distance_km * 10) / 10,
        model_latitude: null, model_longitude: null, model_at: null, model_updated_at: null
      },
      observed,
      `NOAA/NWS Aviation Weather Center METAR for ${s.icao} via aviationweather.gov; place mapped to the station with a built-in list from the OurAirports airport list (public domain) and the Aviation Weather Center station list (public domain)`
    )
  } catch (e) {
    if (e instanceof SourceError) return unknown(`The data source could not be read just now (${e.message}).`, ['a working data source'])
    throw e
  }
}

export const temperature = {
  effort: 'low',
  schema: S.obj({ topic: S.one('temperature', 'other'), locations: S.list(S.text), claim: CLAIM }),
  guide: `Service: gives the current air temperature, in degrees Celsius, at a named place: for a city or coordinates, a MET Norway model estimate for the city centre with the nearest airport station's observation (METAR, NOAA/NWS Aviation Weather Center) as a second figure; for an airport name or code, the airport station's observed temperature.
- topic: "temperature" if the question asks for the air temperature now, currently, right now or at present at a place, in any wording or language, even if the place is missing or not recognised; also when it asks to confirm or check a stated current temperature. "other" if it asks for a forecast, a past or historical temperature, a climate average, sea or water temperature, the temperature of an object or a room, or anything else.
- locations: the place asked about, copied as written: a city or place name ("London", "Karachi", "Tokyo", "London, Ontario", "Heathrow", "New York City", "NYC"), an airport or station code ("EGLL", "LHR"), or coordinates ("51.5074,-0.1278", "35.68 N, 139.69 E"). Copy city names as written (Goa, Lima, Kobe); a 3-4 letter place is read as an airport or station code only when it is written in upper case (LHR, EGLL). Common city aliases and nicknames are resolved in code; same-country namesakes such as Portland, Oregon and Portland, Maine keep the state or region written. One entry for each place asked about. Empty if none is given.
- claim: the stated temperature in degrees Celsius to confirm or compare. ${CLAIM_GUIDE} Leave it null when the stated figure is in Fahrenheit.`,
  check: (f, q) => {
    if (typeof q === 'string' && q.length > 20000) return `the question is too long (${q.length} characters; the limit is 20000)`
    if (f.claim && !numberInText(f.claim.figure, q)) return `${f.claim.figure} is not in the question`
    for (const x of f.locations) {
      if (inText(x, q)) continue
      const c = coordsOf(x)
      if (c && numberInText(Math.abs(c.lat), q) && numberInText(Math.abs(c.lon), q)) continue
      // "London, UK" matches "London in the UK": every word of the place must appear in the question.
      const parts = fold(x).split(' ').filter(w => w.length > 1), qq = ` ${fold(q)} `
      if (parts.length && parts.every(w => qq.includes(` ${w} `))) continue
      // "NYC" and "New York City" name the same place in the built-in alias table.
      const canon = canonCity(x)
      if ([canon, ...(ALIAS_OF.get(canon) ?? [])].some(a => a && qq.includes(` ${a} `))) continue
      return `"${x}" is not in the question`
    }
    return null
  },
  key: f => JSON.stringify(f.topic === 'other' ? ['other'] : [f.locations.map(x => coordsOf(x) ? fold(x) : canonCity(x) || x.trim()).sort(), f.claim]),
  run
}
