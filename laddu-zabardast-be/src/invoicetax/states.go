package invoicetax

import "strings"

var stateNames = map[string]string{
	"01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh",
	"05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh",
	"10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur",
	"15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal",
	"20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat",
	"26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa",
	"31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry",
	"35": "Andaman and Nicobar Islands", "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh",
}

func stateKey(value string) string {
	value = strings.ReplaceAll(strings.ToLower(value), "&", "and")
	return strings.Map(func(r rune) rune {
		if r >= 'a' && r <= 'z' || r >= '0' && r <= '9' {
			return r
		}
		return -1
	}, value)
}

func StateCode(value string) string {
	key := stateKey(value)
	for code, name := range stateNames {
		canonical := stateKey(name)
		if key == code || key == canonical || key == code+canonical || key == canonical+code {
			return code
		}
	}
	return map[string]string{
		"up": "09", "hp": "02", "uk": "05", "uttaranchal": "05", "newdelhi": "07", "nctofdelhi": "07", "nctdelhi": "07",
		"rj": "08", "wb": "19", "orissa": "21", "od": "21", "cg": "22", "mp": "23", "gj": "24", "mh": "27", "ka": "29",
		"kl": "32", "tn": "33", "pondicherry": "34", "ts": "36", "tg": "36", "ap": "37", "jk": "01",
	}[key]
}

func StateName(code string) string { return stateNames[code] }
