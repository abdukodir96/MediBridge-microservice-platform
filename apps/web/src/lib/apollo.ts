import { ApolloClient, InMemoryCache, HttpLink, from } from '@apollo/client';
import { setContext } from '@apollo/client/link/context';
import { GRAPHQL_URL } from '@/lib/graphql/endpoint';

const httpLink = new HttpLink({
	uri: GRAPHQL_URL,
});

const authLink = setContext((_, { headers }) => {
	const token =
		typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
	return {
		headers: {
			...headers,
			...(token ? { authorization: `Bearer ${token}` } : {}),
		},
	};
});

export const apolloClient = new ApolloClient({
	link: from([authLink, httpLink]),
	cache: new InMemoryCache(),
});
