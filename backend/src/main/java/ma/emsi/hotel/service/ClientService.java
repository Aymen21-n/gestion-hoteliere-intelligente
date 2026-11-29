package ma.emsi.hotel.service;

import ma.emsi.hotel.domain.Client;
import ma.emsi.hotel.dto.ClientDto;
import ma.emsi.hotel.dto.ClientRequest;
import ma.emsi.hotel.dto.PageResponse;
import ma.emsi.hotel.exception.ConflictException;
import ma.emsi.hotel.exception.ResourceNotFoundException;
import ma.emsi.hotel.mapper.Mapper;
import ma.emsi.hotel.repository.ClientRepository;
import ma.emsi.hotel.repository.ReservationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class ClientService {
    private final ClientRepository repo;
    private final ReservationRepository reservations;

    private static String normEmail(String e) { return (e == null || e.isBlank()) ? null : e.trim(); }

    @Transactional(readOnly = true)
    public PageResponse<ClientDto> list(String q, int page, int size) {
        var pr = PageResponse.pageRequest(page, size, Sort.by("lastName", "firstName"));
        var res = (q == null || q.isBlank()) ? repo.findAll(pr) : repo.search(q.trim(), pr);
        return PageResponse.from(res.map(c -> Mapper.toDto(c)));
    }

    @Transactional(readOnly = true)
    public ClientDto get(Long id) { return Mapper.toDto(find(id)); }

    public ClientDto create(ClientRequest q) {
        String email = normEmail(q.email());
        if (email != null && repo.existsByEmail(email)) throw new ConflictException("Email déjà utilisé : " + email);
        Client c = new Client();
        Mapper.apply(q, c);
        return Mapper.toDto(repo.save(c));
    }

    public ClientDto update(Long id, ClientRequest q) {
        Client c = find(id);
        String email = normEmail(q.email());
        if (email != null && repo.existsByEmailAndIdNot(email, id))
            throw new ConflictException("Email déjà utilisé : " + email);
        Mapper.apply(q, c);
        return Mapper.toDto(repo.save(c));
    }

    public void delete(Long id) {
        Client c = find(id);
        if (reservations.existsByClientId(id)) throw new ConflictException("Client lié à des réservations");
        repo.delete(c);
    }

    @Transactional(readOnly = true)
    public Client find(Long id) {
        return repo.findById(id).orElseThrow(() -> new ResourceNotFoundException("Client", id));
    }
}