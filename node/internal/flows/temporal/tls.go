package temporal

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/base64"
	"encoding/pem"
	"fmt"
	"math/big"
	"net"
	"time"

	"go.temporal.io/server/common/config"
)

// serverName is the name every service's certificate carries and every client checks.
const serverName = "localhost"

// keys are the engine's certificates for one start, made in memory and never written: a CA,
// a certificate every Temporal service presents (as server, and as client between services),
// and a client certificate for the node's SDK client and Temporal's system worker. Every port
// the server opens requires a certificate from this CA (mutual TLS), so no other process on the
// machine can call it, whatever port it finds.
type keys struct {
	caPEM, servicePEM, serviceKeyPEM, clientPEM, clientKeyPEM []byte
	client                                                    tls.Certificate
	pool                                                      *x509.CertPool
}

func newKeys(now time.Time) (*keys, error) {
	caKey, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return nil, err
	}
	caTemplate := &x509.Certificate{
		SerialNumber: serial(), Subject: pkix.Name{CommonName: "node workflow engine CA"},
		NotBefore: now.Add(-time.Minute), NotAfter: now.AddDate(1, 0, 0),
		KeyUsage: x509.KeyUsageCertSign, BasicConstraintsValid: true, IsCA: true,
	}
	caDER, err := x509.CreateCertificate(rand.Reader, caTemplate, caTemplate, &caKey.PublicKey, caKey)
	if err != nil {
		return nil, err
	}
	ca, err := x509.ParseCertificate(caDER)
	if err != nil {
		return nil, err
	}
	k := &keys{caPEM: pemBlock("CERTIFICATE", caDER), pool: x509.NewCertPool()}
	k.pool.AddCert(ca)
	// The services' certificate: they present it as servers and to each other as clients.
	if k.servicePEM, k.serviceKeyPEM, err = leaf(ca, caKey, now, "node workflow engine",
		[]x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth, x509.ExtKeyUsageClientAuth}); err != nil {
		return nil, err
	}
	if k.clientPEM, k.clientKeyPEM, err = leaf(ca, caKey, now, "node workflow client",
		[]x509.ExtKeyUsage{x509.ExtKeyUsageClientAuth}); err != nil {
		return nil, err
	}
	if k.client, err = tls.X509KeyPair(k.clientPEM, k.clientKeyPEM); err != nil {
		return nil, err
	}
	return k, nil
}

func leaf(ca *x509.Certificate, caKey *ecdsa.PrivateKey, now time.Time, name string, usage []x509.ExtKeyUsage) (certPEM, keyPEM []byte, err error) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return nil, nil, err
	}
	template := &x509.Certificate{
		SerialNumber: serial(), Subject: pkix.Name{CommonName: name},
		NotBefore: now.Add(-time.Minute), NotAfter: now.AddDate(1, 0, 0),
		KeyUsage: x509.KeyUsageDigitalSignature, ExtKeyUsage: usage,
		DNSNames: []string{serverName}, IPAddresses: []net.IP{net.IPv4(127, 0, 0, 1)},
	}
	der, err := x509.CreateCertificate(rand.Reader, template, ca, &key.PublicKey, caKey)
	if err != nil {
		return nil, nil, err
	}
	keyDER, err := x509.MarshalECPrivateKey(key)
	if err != nil {
		return nil, nil, err
	}
	return pemBlock("CERTIFICATE", der), pemBlock("EC PRIVATE KEY", keyDER), nil
}

func serial() *big.Int {
	n, err := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 120))
	if err != nil {
		panic(fmt.Sprintf("crypto/rand: %v", err)) // crypto/rand does not fail on supported systems
	}
	return n
}

func pemBlock(kind string, der []byte) []byte {
	return pem.EncodeToMemory(&pem.Block{Type: kind, Bytes: der})
}

// b64 is how Temporal's configuration takes in-memory certificates: base64 of the PEM.
func b64(p []byte) string { return base64.StdEncoding.EncodeToString(p) }

// serverTLS is Temporal's TLS configuration: mutual TLS on every frontend and internode port,
// and the system worker's client certificate for its calls to the frontend.
func (k *keys) serverTLS() config.RootTLS {
	server := config.ServerTLS{
		CertData: b64(k.servicePEM), KeyData: b64(k.serviceKeyPEM),
		ClientCAData: []string{b64(k.caPEM)}, RequireClientAuth: true,
	}
	client := config.ClientTLS{ServerName: serverName, RootCAData: []string{b64(k.caPEM)}}
	return config.RootTLS{
		Internode: config.GroupTLS{Server: server, Client: client},
		Frontend:  config.GroupTLS{Server: server, Client: client},
		SystemWorker: config.WorkerTLS{
			CertData: b64(k.clientPEM), KeyData: b64(k.clientKeyPEM), Client: client,
		},
	}
}

// clientTLS is what the node's SDK client presents.
func (k *keys) clientTLS() *tls.Config {
	return &tls.Config{
		Certificates: []tls.Certificate{k.client}, RootCAs: k.pool,
		ServerName: serverName, MinVersion: tls.VersionTLS13,
	}
}
